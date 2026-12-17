import { describe, expect, it } from 'vitest'
import { createQr, getCurrentQr, getRollCall, updateRollCall, validateRollCall } from './seanceLive'
import { ApiError } from './client'
import { getRequests, getRequestsTo, json, mockFetch, setXsrfCookie } from '../test/fixtures'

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
