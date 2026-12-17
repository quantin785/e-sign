import { describe, expect, it } from 'vitest'
import { createSignTicket, createSignature } from './scan'
import { ApiError } from './client'
import { getRequests, getRequestsTo, json, mockFetch, setXsrfCookie } from '../test/fixtures'

describe('api/scan', () => {
  it("T50 — createSignTicket et createSignature envoient les bonnes requêtes avec le jeton CSRF ; une erreur remonte le message de l'API", async () => {
    setXsrfCookie('tok')
    const fetchMock = mockFetch({
      'POST /api/scan': json(200, { seance: {}, signTicketExpiresAt: '2026-12-17T09:05:00.000Z' }),
      'POST /api/seances/5/sign': json(200, { seance: {}, emargement: {} }),
    })

    await createSignTicket(5, 'abc')
    await createSignature(5, 'data:image/png;base64,TEST')

    const [scanRequest] = getRequestsTo(fetchMock, 'POST /api/scan')
    const [signRequest] = getRequestsTo(fetchMock, 'POST /api/seances/5/sign')
    expect(getRequests(fetchMock)).toHaveLength(2)
    expect(JSON.parse(scanRequest.body as string)).toEqual({ seanceId: 5, code: 'abc' })
    expect(JSON.parse(signRequest.body as string)).toEqual({ signature: 'data:image/png;base64,TEST' })
    expect(scanRequest.headers.get('X-XSRF-TOKEN')).toBe('tok')
    expect(signRequest.headers.get('X-XSRF-TOKEN')).toBe('tok')

    mockFetch({
      'POST /api/seances/5/sign': json(403, { message: 'Votre autorisation de signer a expiré. Rescannez le QR.' }),
    })

    const refused = createSignature(5, 'data:image/png;base64,TEST')

    await expect(refused).rejects.toBeInstanceOf(ApiError)
    await expect(refused).rejects.toMatchObject({
      status: 403,
      message: 'Votre autorisation de signer a expiré. Rescannez le QR.',
    })
  })
})
