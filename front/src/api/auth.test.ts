import { describe, expect, it } from 'vitest'
import { getCurrentUser, login, logout } from './auth'
import { ApiError } from './client'
import {
  getRequestsTo,
  json,
  mockFetch,
  noContent,
  setXsrfCookie,
  stubLocation,
  studentUser,
  trainerUser,
} from '../test/fixtures'

describe('api/auth', () => {
  it("T14 — login envoie seulement l'email et le mot de passe et renvoie l'utilisateur", async () => {
    setXsrfCookie('tok')
    const fetchMock = mockFetch({ 'POST /api/auth/login': json(200, { user: studentUser }) })

    const user = await login('a@b.fr', 'secret')

    const requests = getRequestsTo(fetchMock, 'POST /api/auth/login')
    expect(requests).toHaveLength(1)
    expect(requests[0].url).toBe('/api/auth/login')
    expect(JSON.parse(requests[0].body as string)).toEqual({ email: 'a@b.fr', password: 'secret' })
    expect(user).toEqual(studentUser)
  })

  it('T14 — login rejette une ApiError 401 sans rediriger', async () => {
    const assign = stubLocation('/login')
    setXsrfCookie('tok')
    mockFetch({ 'POST /api/auth/login': json(401, { message: 'Identifiants incorrects.' }) })

    const result = login('a@b.fr', 'secret')

    await expect(result).rejects.toBeInstanceOf(ApiError)
    await expect(result).rejects.toMatchObject({ status: 401, message: 'Identifiants incorrects.' })
    expect(assign).not.toHaveBeenCalled()
  })

  it("T15 — getCurrentUser appelle GET /api/me et renvoie l'utilisateur", async () => {
    const fetchMock = mockFetch({ 'GET /api/me': json(200, { user: trainerUser }) })

    const user = await getCurrentUser()

    expect(getRequestsTo(fetchMock, 'GET /api/me')).toHaveLength(1)
    expect(user).toEqual(trainerUser)
  })

  it('T15 — getCurrentUser renvoie null sur 401, sans redirection', async () => {
    const assign = stubLocation('/formateur')
    mockFetch({ 'GET /api/me': json(401, {}) })

    const user = await getCurrentUser()

    expect(user).toBeNull()
    expect(assign).not.toHaveBeenCalled()
  })

  it('T16 — logout envoie POST /api/auth/logout sans corps', async () => {
    setXsrfCookie('tok')
    const fetchMock = mockFetch({ 'POST /api/auth/logout': noContent() })

    const result = await logout()

    const requests = getRequestsTo(fetchMock, 'POST /api/auth/logout')
    expect(requests).toHaveLength(1)
    expect(requests[0].url).toBe('/api/auth/logout')
    expect(requests[0].body).toBeUndefined()
    expect(requests[0].headers.get('X-XSRF-TOKEN')).toBe('tok')
    expect(result).toBeUndefined()
  })
})
