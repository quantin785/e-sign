import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QrDisplay } from '../api/seanceLive'
import {
  NETWORK_ERROR_MESSAGE,
  getRequestsTo,
  json,
  mockFetch,
  networkError,
  pendingReply,
  setXsrfCookie,
} from '../test/fixtures'
import { useRotatingQr } from './useRotatingQr'

const POST_QR = 'POST /api/seances/1/qr'
const GET_QR = 'GET /api/seances/1/qr/current'

const REFRESH_MARGIN_MS = 500
const RETRY_DELAY_MS = 5000

function makeQr(changes: Partial<QrDisplay> = {}): QrDisplay {
  return {
    seanceId: 1,
    code: 'abc',
    scanPath: '/scan?seance=1&code=abc',
    rotationSeconds: 30,
    secondsRemaining: 30,
    expiresAt: '2026-12-17T11:30:00.000Z',
    ...changes,
  }
}

/** Fait avancer l'horloge simulée et laisse React traiter les réponses reçues. */
async function advance(milliseconds: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds)
  })
}

function countRequests(fetchMock: ReturnType<typeof mockFetch>, routeKey: string) {
  return getRequestsTo(fetchMock, routeKey).length
}

describe('useRotatingQr', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setXsrfCookie('tok')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('T42 — au montage : un seul POST, puis qr et secondsRemaining du serveur, isLoading vrai puis faux', async () => {
    const fetchMock = mockFetch({
      [POST_QR]: json(200, makeQr({ secondsRemaining: 7 })),
    })

    const { result } = renderHook(() => useRotatingQr(1))
    expect(result.current.isLoading).toBe(true)
    await advance(0)

    expect(result.current.isLoading).toBe(false)
    expect(result.current.qr?.code).toBe('abc')
    expect(result.current.secondsRemaining).toBe(7)
    expect(countRequests(fetchMock, POST_QR)).toBe(1)
    expect(countRequests(fetchMock, GET_QR)).toBe(0)
  })

  it('T43 — le GET suivant part après secondsRemaining × 1000 + 500 ms, pas toutes les 30 s fixes', async () => {
    const fetchMock = mockFetch({
      [POST_QR]: json(200, makeQr({ secondsRemaining: 7 })),
      [GET_QR]: json(200, makeQr({ code: 'def', secondsRemaining: 30 })),
    })
    const { result } = renderHook(() => useRotatingQr(1))
    await advance(0)

    await advance(7 * 1000 + REFRESH_MARGIN_MS - 1)
    const getsJustBefore = countRequests(fetchMock, GET_QR)
    await advance(1)

    expect(getsJustBefore).toBe(0)
    expect(countRequests(fetchMock, GET_QR)).toBe(1)
    expect(result.current.qr?.code).toBe('def')

    await advance(30 * 1000 + REFRESH_MARGIN_MS - 1)
    const getsBeforeSecondWindow = countRequests(fetchMock, GET_QR)
    await advance(1)

    expect(getsBeforeSecondWindow).toBe(1)
    expect(countRequests(fetchMock, GET_QR)).toBe(2)
    expect(countRequests(fetchMock, POST_QR)).toBe(1)
  })

  it('T44 — le compteur diminue chaque seconde et se recale sur la valeur du serveur', async () => {
    mockFetch({
      [POST_QR]: json(200, makeQr({ secondsRemaining: 7 })),
      [GET_QR]: json(200, makeQr({ code: 'def', secondsRemaining: 28 })),
    })
    const { result } = renderHook(() => useRotatingQr(1))
    await advance(0)

    await advance(3000)
    const afterThreeSeconds = result.current.secondsRemaining
    await advance(4400)
    const waitingForServer = result.current.secondsRemaining
    await advance(100)

    expect(afterThreeSeconds).toBe(4)
    expect(waitingForServer).toBe(0)
    expect(result.current.secondsRemaining).toBe(28)
  })

  it.each([403, 404, 409])(
    'T45 — sur %i au POST : le hook expose le message et s’arrête',
    async (status) => {
      const fetchMock = mockFetch({
        [POST_QR]: json(status, { message: 'Refusé par l’API.' }),
      })

      const { result } = renderHook(() => useRotatingQr(1))
      await advance(0)
      await advance(120 * 1000)

      expect(result.current.error).toBe('Refusé par l’API.')
      expect(result.current.qr).toBeNull()
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(vi.getTimerCount()).toBe(0)
    },
  )

  it('T45 — variante : POST 200 puis GET 409 : le hook s’arrête avec le message', async () => {
    const fetchMock = mockFetch({
      [POST_QR]: json(200, makeQr({ secondsRemaining: 7 })),
      [GET_QR]: json(409, { message: 'La séance est clôturée.' }),
    })

    const { result } = renderHook(() => useRotatingQr(1))
    await advance(0)
    await advance(120 * 1000)

    expect(result.current.error).toBe('La séance est clôturée.')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('T46 — sur une erreur réseau : message exposé, nouvel essai après 5 s, l’erreur disparaît au succès', async () => {
    const fetchMock = mockFetch({
      [POST_QR]: [networkError(), json(200, makeQr())],
    })

    const { result } = renderHook(() => useRotatingQr(1))
    await advance(0)
    const errorAfterFirstTry = result.current.error
    await advance(RETRY_DELAY_MS - 1)
    const postsJustBefore = countRequests(fetchMock, POST_QR)
    await advance(1)

    expect(errorAfterFirstTry).toBe(NETWORK_ERROR_MESSAGE)
    expect(postsJustBefore).toBe(1)
    expect(countRequests(fetchMock, POST_QR)).toBe(2)
    expect(result.current.error).toBeNull()
    expect(result.current.qr?.code).toBe('abc')
  })

  it('T47 — au démontage, aucun timer ne reste actif, même si une requête était en cours', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const pendingGet = pendingReply()
    const fetchMock = mockFetch({
      [POST_QR]: json(200, makeQr({ secondsRemaining: 7 })),
      [GET_QR]: pendingGet.reply,
    })

    // Cas 1 : POST résolu, GET pas encore parti.
    const first = renderHook(() => useRotatingQr(1))
    await advance(0)
    first.unmount()
    const timersAfterFirstUnmount = vi.getTimerCount()
    await advance(60 * 1000)

    // Cas 2 : GET en attente au moment du démontage.
    const second = renderHook(() => useRotatingQr(1))
    await advance(7 * 1000 + REFRESH_MARGIN_MS)
    second.unmount()
    await act(async () => {
      await pendingGet.resolveWith(json(200, makeQr({ code: 'def' })))
    })
    const requestsAfterSecondUnmount = fetchMock.mock.calls.length
    await advance(60 * 1000)

    expect(timersAfterFirstUnmount).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
    expect(fetchMock.mock.calls).toHaveLength(requestsAfterSecondUnmount)
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('T48 — au changement d’id, les timers de l’ancienne séance sont arrêtés et un POST part pour la nouvelle', async () => {
    const fetchMock = mockFetch({
      [POST_QR]: json(200, makeQr({ secondsRemaining: 7 })),
      [GET_QR]: json(200, makeQr()),
      'POST /api/seances/2/qr': json(200, makeQr({ seanceId: 2, secondsRemaining: 7 })),
      'GET /api/seances/2/qr/current': json(200, makeQr({ seanceId: 2 })),
    })
    const { rerender } = renderHook(({ id }) => useRotatingQr(id), {
      initialProps: { id: 1 },
    })
    await advance(0)

    rerender({ id: 2 })
    await advance(60 * 1000)

    expect(countRequests(fetchMock, 'POST /api/seances/2/qr')).toBe(1)
    expect(countRequests(fetchMock, GET_QR)).toBe(0)
  })

  it('l’erreur d’une séance n’apparaît plus après un changement d’id', async () => {
    mockFetch({
      [POST_QR]: json(404, { message: 'Séance introuvable.' }),
      'POST /api/seances/2/qr': pendingReply().reply,
    })
    const { result, rerender } = renderHook(({ id }) => useRotatingQr(id), {
      initialProps: { id: 1 },
    })
    await advance(0)
    const errorOfFirstSeance = result.current.error

    rerender({ id: 2 })

    expect(errorOfFirstSeance).toBe('Séance introuvable.')
    expect(result.current.error).toBeNull()
    expect(result.current.isLoading).toBe(true)
  })
})
