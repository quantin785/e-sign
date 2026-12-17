import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createConnectionId,
  createQr,
  getCurrentQr,
  getRollCall,
  getSeanceLive,
  subscribeToSeanceLive,
  updateRollCall,
  validateRollCall,
  type SeanceLiveEvent,
} from './seanceLive'
import { ApiError } from './client'
import { getRequests, getRequestsTo, json, mockFetch, setXsrfCookie } from '../test/fixtures'
import { FakeTransmit } from '../hooks/fakeTransmit'
import { makeLiveState } from '../hooks/liveStateFixture'

// Le vrai client Transmit ouvre un flux réseau : on le remplace par un faux client.
vi.mock('@adonisjs/transmit-client', async () => {
  const { FakeTransmit: Fake } = await import('../hooks/fakeTransmit')
  return { Transmit: Fake }
})

const ROLL_CALL_URL = '/api/seances/5/roll-call'
const EMPTY_ROLL_CALL = { seance: {}, students: [], isEditable: true }

describe('api/seanceLive', () => {
  it("T108 — bonnes URLs et méthodes, jeton CSRF sur les écritures, messages d'erreur de l'API", async () => {
    setXsrfCookie('tok')
    const fetchMock = mockFetch({
      [`GET ${ROLL_CALL_URL}`]: json(200, EMPTY_ROLL_CALL),
      [`PUT ${ROLL_CALL_URL}`]: json(200, EMPTY_ROLL_CALL),
      [`POST ${ROLL_CALL_URL}/validate`]: json(200, EMPTY_ROLL_CALL),
    })
    const entries = [{ studentId: 7, status: 'LATE' as const }]

    await getRollCall(5)
    await updateRollCall(5, entries)
    await validateRollCall(5)

    const [getRequest] = getRequestsTo(fetchMock, `GET ${ROLL_CALL_URL}`)
    const [putRequest] = getRequestsTo(fetchMock, `PUT ${ROLL_CALL_URL}`)
    const [postRequest] = getRequestsTo(fetchMock, `POST ${ROLL_CALL_URL}/validate`)
    expect(getRequests(fetchMock)).toHaveLength(3)
    expect(getRequest.headers.get('X-XSRF-TOKEN')).toBeNull()
    expect(JSON.parse(putRequest.body as string)).toEqual({ entries })
    expect(putRequest.headers.get('X-XSRF-TOKEN')).toBe('tok')
    expect(postRequest.headers.get('X-XSRF-TOKEN')).toBe('tok')

    // Les erreurs 4xx remontent le message de l'API.
    mockFetch({
      [`GET ${ROLL_CALL_URL}`]: json(403, { message: 'Accès refusé.' }),
      [`PUT ${ROLL_CALL_URL}`]: json(409, { message: "L'appel est déjà validé." }),
      [`POST ${ROLL_CALL_URL}/validate`]: json(422, { message: 'Il manque le statut de 2 apprenant(s).' }),
    })

    const getResult = getRollCall(5)
    const putResult = updateRollCall(5, [{ studentId: 7, status: 'PRESENT' }])
    const postResult = validateRollCall(5)

    await expect(getResult).rejects.toBeInstanceOf(ApiError)
    await expect(getResult).rejects.toMatchObject({ status: 403, message: 'Accès refusé.' })
    await expect(putResult).rejects.toMatchObject({ status: 409, message: "L'appel est déjà validé." })
    await expect(postResult).rejects.toMatchObject({
      status: 422,
      message: 'Il manque le statut de 2 apprenant(s).',
    })
  })

  it("T41 — createQr : POST avec X-XSRF-TOKEN ; getCurrentQr : GET sans jeton ; l'erreur 409 remonte le message", async () => {
    setXsrfCookie('tok')
    const display = { seanceId: 5, code: 'abc', scanPath: '/scan?seance=5&code=abc' }
    const fetchMock = mockFetch({
      'POST /api/seances/5/qr': json(200, display),
      'GET /api/seances/5/qr/current': json(200, display),
    })

    await createQr(5)
    await getCurrentQr(5)

    const [postRequest] = getRequestsTo(fetchMock, 'POST /api/seances/5/qr')
    const [getRequest] = getRequestsTo(fetchMock, 'GET /api/seances/5/qr/current')
    expect(getRequests(fetchMock)).toHaveLength(2)
    expect(postRequest.headers.get('X-XSRF-TOKEN')).toBe('tok')
    expect(getRequest.headers.get('X-XSRF-TOKEN')).toBeNull()

    mockFetch({
      'POST /api/seances/5/qr': json(409, { message: "Validez l'appel avant d'afficher le QR." }),
    })

    const refused = createQr(5)

    await expect(refused).rejects.toBeInstanceOf(ApiError)
    await expect(refused).rejects.toMatchObject({
      status: 409,
      message: "Validez l'appel avant d'afficher le QR.",
    })
  })
})

describe('api/seanceLive : suivi en direct', () => {
  beforeEach(() => {
    FakeTransmit.reset()
  })

  /** Handlers espions, et le client Transmit créé par `subscribeToSeanceLive(5, …)`. */
  function subscribeToSeance5() {
    const handlers = {
      onEvent: vi.fn(),
      onSubscribed: vi.fn(),
      onDenied: vi.fn(),
      onConnectionChange: vi.fn(),
      onConnectionLost: vi.fn(),
    }
    const cleanup = subscribeToSeanceLive(5, handlers)
    return { handlers, cleanup, transmit: FakeTransmit.instances[0] }
  }

  it("T29 — getSeanceLive fait un GET /api/seances/5/live sans jeton CSRF, et une erreur remonte le message de l'API", async () => {
    setXsrfCookie('tok')
    const live = makeLiveState()
    const fetchMock = mockFetch({
      'GET /api/seances/5/live': [json(200, live), json(403, { message: 'Accès refusé.' })],
    })

    const received = await getSeanceLive(5)
    const refused = getSeanceLive(5)

    const [request] = getRequestsTo(fetchMock, 'GET /api/seances/5/live')
    expect(request.method).toBe('GET')
    expect(request.url).toBe('/api/seances/5/live')
    expect(request.headers.get('X-XSRF-TOKEN')).toBeNull()
    expect(received).toEqual(live)
    await expect(refused).rejects.toBeInstanceOf(ApiError)
    await expect(refused).rejects.toMatchObject({ status: 403, message: 'Accès refusé.' })
  })

  it("T30 — subscribeToSeanceLive crée le client sur l'origine courante, s'abonne à seances/5 et relaie les événements et l'abonnement", () => {
    const event: SeanceLiveEvent = {
      type: 'SIGNED',
      studentId: 12,
      signedAt: '2026-12-17T09:12:00.000Z',
      method: 'QR',
    }

    const { handlers, transmit } = subscribeToSeance5()
    transmit.options.onSubscription?.('seances/5')
    transmit.options.onSubscription?.('seances/9')
    transmit.emit('seances/5', event)

    const subscription = transmit.subscriptions.get('seances/5')!
    expect(FakeTransmit.instances).toHaveLength(1)
    expect(transmit.options.baseUrl).toBe(window.location.origin)
    expect(transmit.subscription).toHaveBeenCalledWith('seances/5')
    expect(subscription.create).toHaveBeenCalledTimes(1)
    expect(handlers.onSubscribed).toHaveBeenCalledTimes(1)
    expect(handlers.onEvent).toHaveBeenCalledTimes(1)
    expect(handlers.onEvent).toHaveBeenCalledWith(event)
  })

  it("T31 — seul un 400 est un refus d'accès ; les tentatives de reconnexion et l'échec définitif sont relayés", () => {
    const { handlers, transmit } = subscribeToSeance5()

    transmit.options.onSubscribeFailed?.(new Response(null, { status: 400 }))
    transmit.options.onReconnectAttempt?.(1)
    transmit.options.onReconnectFailed?.()

    expect(handlers.onDenied).toHaveBeenCalledTimes(1)
    expect(handlers.onConnectionChange).toHaveBeenCalledTimes(1)
    expect(handlers.onConnectionLost).toHaveBeenCalledTimes(1)
  })

  it("T31b — un abonnement qui échoue en 401, 403 ou 500 n'est pas un refus d'accès : la connexion est donnée pour perdue", () => {
    const { handlers, transmit } = subscribeToSeance5()

    ;[401, 403, 500].forEach((status) => {
      transmit.options.onSubscribeFailed?.(new Response(null, { status }))
    })

    expect(handlers.onDenied).not.toHaveBeenCalled()
    expect(handlers.onConnectionLost).toHaveBeenCalledTimes(3)
  })

  it('T32 — la fonction de nettoyage désabonne et ferme le flux, une seule fois', () => {
    const { handlers, cleanup, transmit } = subscribeToSeance5()
    const subscription = transmit.subscriptions.get('seances/5')!

    cleanup()
    cleanup()
    transmit.emit('seances/5', { type: 'SCAN_REFUSED', studentId: 12, reason: 'NOT_ENROLLED', refusedAt: '' })
    transmit.options.onSubscription?.('seances/5')

    expect(subscription.delete).toHaveBeenCalledTimes(1)
    expect(transmit.close).toHaveBeenCalledTimes(1)
    expect(handlers.onEvent).not.toHaveBeenCalled()
    expect(handlers.onSubscribed).not.toHaveBeenCalled()
  })

  it('T32b — l’identifiant de connexion ne dépend pas de crypto.randomUUID (absent en http sur le réseau local)', () => {
    const randomUUID = vi.spyOn(crypto, 'randomUUID')
    const { transmit } = subscribeToSeance5()

    const first = transmit.options.uidGenerator?.()
    const second = createConnectionId()

    expect(transmit.options.uidGenerator).toBe(createConnectionId)
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(second).not.toBe(first)
    expect(randomUUID).not.toHaveBeenCalled()
    randomUUID.mockRestore()
  })
})
