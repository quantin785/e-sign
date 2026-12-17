import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { User } from './api/types'
import {
  adminUser,
  getRequestsTo,
  json,
  mockFetch,
  networkError,
  noContent,
  setXsrfCookie,
  stubLocation,
  studentUser,
  trainerUser,
  type Reply,
} from './test/fixtures'
import { currentPath, renderApp } from './test/renderApp'

const APP_NAME = /émargement|e-sign/i
const NOT_FOUND = 'Page introuvable.'

describe('App — routage', () => {
  it('F15 — / sans session redirige vers /login (formulaire de connexion affiché)', async () => {
    mockFetch({ 'GET /api/me': json(401, {}) })

    const router = renderApp('/')

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(await screen.findByLabelText(/mot de passe/i)).toBeInTheDocument()
  })

  it.each([
    ['ADMIN', adminUser, '/admin'],
    ['FORMATEUR', trainerUser, '/formateur'],
    ['APPRENANT', studentUser, '/apprenant'],
  ] as [string, User, string][])("F16 — / avec une session %s redirige vers l'accueil %s", async (_role, user, homePath) => {
    mockFetch({ 'GET /api/me': json(200, { user }) })

    const router = renderApp('/')

    await waitFor(() => expect(currentPath(router)).toBe(homePath))
  })

  it.each([
    ['non connecté', json(401, {})],
    ['connecté', json(200, { user: adminUser })],
  ] as [string, Reply][])('F17 — une URL inconnue affiche « Page introuvable. » (%s)', async (_label, meReply) => {
    mockFetch({ 'GET /api/me': meReply })

    renderApp('/nimporte/quoi')

    expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument()
  })
})

describe('App — layouts', () => {
  it.each([
    // Les accueils provisoires admin et formateur ont été remplacés par les vraies pages
    // (ESIGN-11 : planning des séances, ESIGN-04 : emploi du temps).
    ['ADMIN', adminUser, '/admin', /administrat/i, 'Planning des séances'],
    ['FORMATEUR', trainerUser, '/formateur', /format(eur|rice)/i, 'Mon emploi du temps'],
    ['APPRENANT', studentUser, '/apprenant', /apprenant/i, 'Mon espace'],
  ] as [string, User, string, RegExp, string][])(
    "F21 — l'espace %s a son layout et son accueil",
    async (_role, user, homePath, roleLabel, homeTitle) => {
      mockFetch({ 'GET /api/me': json(200, { user }) })

      renderApp(homePath)

      expect(await screen.findByRole('heading', { level: 1, name: homeTitle })).toBeInTheDocument()
      expect(screen.getAllByText(APP_NAME).length).toBeGreaterThan(0)
      expect(screen.getAllByText(new RegExp(user.firstName)).length).toBeGreaterThan(0)
      expect(screen.getAllByText(new RegExp(user.lastName)).length).toBeGreaterThan(0)
      expect(screen.getAllByText(roleLabel).length).toBeGreaterThan(0)
      expect(screen.getByRole('button', { name: 'Déconnexion' })).toBeInTheDocument()
      expect(within(screen.getByRole('navigation', { name: 'Navigation principale' })).getAllByRole('link').length).toBeGreaterThan(0)
    },
  )

  it('F22 — « Déconnexion » dans le layout renvoie vers /login et vide l’utilisateur', async () => {
    setXsrfCookie('tok')
    const fetchMock = mockFetch({
      'GET /api/me': json(200, { user: trainerUser }),
      'POST /api/auth/logout': noContent(),
    })
    const router = renderApp('/formateur')

    fireEvent.click(await screen.findByRole('button', { name: 'Déconnexion' }))

    await waitFor(() => expect(currentPath(router)).toBe('/login'))
    expect(await screen.findByLabelText(/mot de passe/i)).toBeInTheDocument()
    expect(getRequestsTo(fetchMock, 'POST /api/auth/logout')).toHaveLength(1)
    await act(() => router.navigate('/formateur'))
    await waitFor(() => expect(currentPath(router)).toBe('/login?redirect=%2Fformateur'))
  })

  // Décision du ticket : si l'API de déconnexion échoue, on va quand même sur /login, sans boucle.
  it.each([
    ['401 (session déjà expirée)', json(401, {})],
    ['erreur réseau', networkError()],
  ] as [string, Reply][])('F22 — « Déconnexion » mène à /login même si l’API échoue (%s)', async (_label, logoutReply) => {
    const assign = stubLocation('/formateur')
    setXsrfCookie('tok')
    mockFetch({
      'GET /api/me': json(200, { user: trainerUser }),
      'POST /api/auth/logout': logoutReply,
    })
    const router = renderApp('/formateur')

    fireEvent.click(await screen.findByRole('button', { name: 'Déconnexion' }))

    await waitFor(() => expect(currentPath(router)).toBe('/login'))
    expect(await screen.findByLabelText(/mot de passe/i)).toBeInTheDocument()
    expect(assign).not.toHaveBeenCalled()
  })
})
