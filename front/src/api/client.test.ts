import { describe, expect, it } from 'vitest'
import { ApiError, apiDelete, apiGet, apiPatch, apiPost, apiPut, apiRequest } from './client'
import {
  NETWORK_ERROR_MESSAGE,
  getRequests,
  json,
  mockFetch,
  networkError,
  noContent,
  setXsrfCookie,
  stubLocation,
} from '../test/fixtures'

const HTML_CONTENT = { 'Content-Type': 'text/html' }

/** Lance la requête et renvoie l'erreur levée (ou échoue si rien n'est levé). */
async function catchError(request: Promise<unknown>): Promise<ApiError> {
  return request.then(
    () => {
      throw new Error('La requête aurait dû échouer.')
    },
    (error: ApiError) => error,
  )
}

describe('api/client', () => {
  it('T1 — un GET part avec les cookies, Accept: application/json, sur une URL relative, sans en-tête CSRF', async () => {
    setXsrfCookie('abc')
    const fetchMock = mockFetch({ 'GET /api/me': json(200, { ok: true }) })

    const result = await apiGet('/me')

    const requests = getRequests(fetchMock)
    expect(requests).toHaveLength(1)
    expect(requests[0].url).toBe('/api/me')
    expect(requests[0].method).toBe('GET')
    expect(requests[0].credentials).toBe('include')
    expect(requests[0].headers.get('Accept')).toBe('application/json')
    expect(requests[0].headers.has('X-XSRF-TOKEN')).toBe(false)
    expect(requests[0].body).toBeUndefined()
    expect(result).toEqual({ ok: true })
  })

  it('T2 — un POST envoie le jeton CSRF décodé et un corps JSON', async () => {
    setXsrfCookie('abc%3D%3D')
    const fetchMock = mockFetch({ 'POST /api/seances': json(200, { id: 1 }) })

    await apiPost('/seances', { title: 'Cours' })

    const requests = getRequests(fetchMock)
    expect(requests).toHaveLength(1)
    expect(requests[0].url).toBe('/api/seances')
    expect(requests[0].headers.get('X-XSRF-TOKEN')).toBe('abc==')
    expect(requests[0].headers.get('Content-Type')).toBe('application/json')
    expect(requests[0].body).toBe(JSON.stringify({ title: 'Cours' }))
    expect(requests[0].credentials).toBe('include')
  })

  it.each([
    ['PUT', () => apiPut('/x/1', { value: 1 })],
    ['PATCH', () => apiPatch('/x/1', { value: 1 })],
    ['DELETE', () => apiDelete('/x/1')],
  ])('T3 — %s porte aussi le jeton CSRF', async (method, sendRequest) => {
    setXsrfCookie('tok')
    const fetchMock = mockFetch({ [`${method} /api/x/1`]: noContent() })

    await sendRequest()

    const requests = getRequests(fetchMock)
    expect(requests).toHaveLength(1)
    expect(requests[0].method).toBe(method)
    expect(requests[0].headers.get('X-XSRF-TOKEN')).toBe('tok')
  })

  it("T4 — sans cookie XSRF, une écriture récupère d'abord le jeton par GET /api/health", async () => {
    const fetchMock = mockFetch({
      'GET /api/health': () => {
        setXsrfCookie('neuf')
        return json(200, { ok: true })()
      },
      'POST /api/auth/logout': json(200, {}),
    })

    await apiPost('/auth/logout')

    const requests = getRequests(fetchMock)
    expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
      'GET /api/health',
      'POST /api/auth/logout',
    ])
    expect(requests[1].headers.get('X-XSRF-TOKEN')).toBe('neuf')
  })

  it('T4 — sans cookie XSRF, un GET ne déclenche pas /api/health', async () => {
    const fetchMock = mockFetch({ 'GET /api/me': json(200, {}) })

    await apiGet('/me')

    expect(getRequests(fetchMock).map((request) => request.url)).toEqual(['/api/me'])
  })

  it('T5 — une réponse 204 renvoie undefined', async () => {
    setXsrfCookie('tok')
    mockFetch({ 'DELETE /api/x/1': noContent() })

    const result = await apiDelete('/x/1')

    expect(result).toBeUndefined()
  })

  it('T6 — un 401 redirige vers la connexion avec le chemin et la query courants, et lève une ApiError', async () => {
    const assign = stubLocation('/formateur/seances/3?onglet=appel')
    mockFetch({ 'GET /api/seances/3': json(401, { message: 'Session expirée.' }) })

    const error = await catchError(apiGet('/seances/3'))

    expect(assign).toHaveBeenCalledTimes(1)
    expect(assign).toHaveBeenCalledWith('/login?redirect=%2Fformateur%2Fseances%2F3%3Fonglet%3Dappel')
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
  })

  it("T7 — pas de redirection sur 401 quand l'appel l'a désactivée", async () => {
    const assign = stubLocation('/formateur')
    mockFetch({ 'GET /api/me': json(401, {}) })

    const error = await catchError(apiRequest('GET', '/me', { shouldRedirectOnUnauthorized: false }))

    expect(assign).not.toHaveBeenCalled()
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
  })

  it('T8 — pas de redirection sur 401 quand on est déjà sur /login (anti-boucle)', async () => {
    const assign = stubLocation('/login?redirect=%2Fadmin')
    mockFetch({ 'GET /api/seances': json(401, {}) })

    const error = await catchError(apiGet('/seances'))

    expect(assign).not.toHaveBeenCalled()
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
  })

  it("T9 — le message de l'API est repris tel quel dans l'ApiError (403 jamais contourné)", async () => {
    const assign = stubLocation('/formateur')
    setXsrfCookie('tok')
    mockFetch({ 'POST /api/x': json(403, { message: 'Action réservée au formateur de la séance.' }) })

    const error = await catchError(apiPost('/x'))

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toBeInstanceOf(Error)
    expect(error.status).toBe(403)
    expect(error.message).toBe('Action réservée au formateur de la séance.')
    expect(error.fieldErrors).toEqual({})
    expect(assign).not.toHaveBeenCalled()
  })

  const ADONIS_DEFAULT_BODY = JSON.stringify({ errors: [{ message: 'Unauthorized access' }] })

  it.each([
    [401, ''],
    [403, ''],
    [404, ''],
    [429, ''],
    [500, ''],
    [503, ''],
    [401, ADONIS_DEFAULT_BODY],
    [403, ADONIS_DEFAULT_BODY],
    [404, ADONIS_DEFAULT_BODY],
    [429, ADONIS_DEFAULT_BODY],
    [500, ADONIS_DEFAULT_BODY],
    [503, ADONIS_DEFAULT_BODY],
  ])('T10 — sans message dans la réponse %i (corps « %s »), un message français de repli est utilisé', async (status, rawBody) => {
    mockFetch({
      'GET /api/x': () =>
        new Response(rawBody, { status, headers: { 'Content-Type': 'application/json' } }),
    })

    const error = await catchError(apiRequest('GET', '/x', { shouldRedirectOnUnauthorized: false }))

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(status)
    expect(error.message.trim()).not.toBe('')
    expect(error.message).not.toContain('Unauthorized access')
  })

  it('T10 — les messages de repli sont distincts pour 401, 403, 404, 429 et 5xx (500 et 503 identiques)', async () => {
    mockFetch({
      'GET /api/401': json(401, {}),
      'GET /api/403': json(403, {}),
      'GET /api/404': json(404, {}),
      'GET /api/429': json(429, {}),
      'GET /api/500': json(500, {}),
      'GET /api/503': json(503, {}),
    })
    const options = { shouldRedirectOnUnauthorized: false }

    const unauthorized = await catchError(apiRequest('GET', '/401', options))
    const forbidden = await catchError(apiRequest('GET', '/403', options))
    const notFound = await catchError(apiRequest('GET', '/404', options))
    const tooManyRequests = await catchError(apiRequest('GET', '/429', options))
    const serverError = await catchError(apiRequest('GET', '/500', options))
    const unavailable = await catchError(apiRequest('GET', '/503', options))

    const messages = [unauthorized, forbidden, notFound, tooManyRequests, serverError].map(
      (error) => error.message,
    )
    expect(new Set(messages).size).toBe(5)
    expect(unavailable.message).toBe(serverError.message)
  })

  it("T11 — une réponse non JSON (page HTML d'un proxy en 502) donne une ApiError propre", async () => {
    mockFetch({
      'GET /api/me': () => new Response('<html>Bad Gateway</html>', { status: 502, headers: HTML_CONTENT }),
      'GET /api/500': json(500, {}),
    })

    const error = await catchError(apiGet('/me'))
    const serverError = await catchError(apiGet('/500'))

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(502)
    expect(error.message).toBe(serverError.message)
  })

  it('T12 — les erreurs de validation 422 alimentent fieldErrors', async () => {
    setXsrfCookie('tok')
    mockFetch({
      'POST /api/auth/login': json(422, {
        errors: [
          { field: 'email', message: "L'email est invalide." },
          { field: 'password', message: 'Le mot de passe est requis.' },
          { message: 'Erreur sans champ.' },
        ],
      }),
    })

    const error = await catchError(apiPost('/auth/login', { email: 'pas-un-email', password: '' }))

    expect(error.status).toBe(422)
    expect(error.fieldErrors).toEqual({
      email: "L'email est invalide.",
      password: 'Le mot de passe est requis.',
    })
    expect(error.message.trim()).not.toBe('')
  })

  it('T13 — une erreur réseau sur un GET lève une ApiError de statut 0 avec le message réseau', async () => {
    const assign = stubLocation('/formateur')
    mockFetch({ 'GET /api/me': networkError() })

    const error = await catchError(apiGet('/me'))

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
    expect(error.message).toBe(NETWORK_ERROR_MESSAGE)
    expect(assign).not.toHaveBeenCalled()
  })

  it('T13 — une erreur réseau sur un POST lève une ApiError de statut 0 avec le message réseau', async () => {
    const assign = stubLocation('/formateur')
    setXsrfCookie('tok')
    mockFetch({ 'POST /api/x': networkError() })

    const error = await catchError(apiPost('/x'))

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
    expect(error.message).toBe(NETWORK_ERROR_MESSAGE)
    expect(assign).not.toHaveBeenCalled()
  })
})
