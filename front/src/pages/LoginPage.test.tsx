import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../api/types'
import {
  NETWORK_ERROR_MESSAGE,
  adminUser,
  getRequestsTo,
  json,
  mockFetch,
  networkError,
  pendingReply,
  setXsrfCookie,
  stubLocation,
  studentUser,
  trainerUser,
} from '../test/fixtures'
import { currentPath, getLoginForm, renderApp, submitLoginForm } from '../test/renderApp'

// Page de scan simulée (zone A), pour vérifier le retour au scan après la connexion.
vi.mock('../routes/seanceLive', async (importOriginal) => {
  const original = await importOriginal<typeof import('../routes/seanceLive')>()
  const { createElement } = await import('react')
  return {
    ...original,
    seanceLiveStudentRoutes: [{ path: '/scan', element: createElement('p', null, 'Page de scan') }],
  }
})

const LOGIN_ROUTE = 'POST /api/auth/login'
const WRONG_CREDENTIALS = 'Identifiants incorrects.'

beforeEach(() => {
  setXsrfCookie('tok')
})

describe('pages/LoginPage — formulaire', () => {
  it('F24 — le formulaire est complet et sans lien « Mot de passe oublié »', async () => {
    mockFetch({ 'GET /api/me': json(401, {}) })

    renderApp('/login')

    await screen.findByLabelText(/mot de passe/i)
    const { emailInput, passwordInput, submitButton } = getLoginForm()
    expect(emailInput).toHaveAttribute('autocomplete', expect.stringMatching(/^(email|username)$/))
    expect(passwordInput).toHaveAttribute('type', 'password')
    expect(passwordInput).toHaveAttribute('autocomplete', 'current-password')
    expect(submitButton).toBeInTheDocument()
    expect(screen.getByText(/mot de passe oublié\s*:\s*contactez l['’]administration/i)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /mot de passe oublié/i })).not.toBeInTheDocument()
  })
})

describe('pages/LoginPage — redirections', () => {
  it.each([
    // Accueils réels depuis ESIGN-11 (admin) et ESIGN-04 (formateur).
    ['ADMIN', adminUser, '/admin', 'Planning des séances'],
    ['FORMATEUR', trainerUser, '/formateur', 'Mon emploi du temps'],
    ['APPRENANT', studentUser, '/apprenant', 'Mon espace'],
  ] as [string, User, string, string][])("F25 — une connexion %s réussie mène à l'accueil %s", async (_role, user, homePath, homeTitle) => {
    const fetchMock = mockFetch({
      'GET /api/me': json(401, {}),
      [LOGIN_ROUTE]: json(200, { user }),
    })
    const router = renderApp('/login')

    await submitLoginForm(user.email, 'password')

    await waitFor(() => expect(currentPath(router)).toBe(homePath))
    expect(await screen.findByRole('heading', { level: 1, name: homeTitle })).toBeInTheDocument()
    const loginRequests = getRequestsTo(fetchMock, LOGIN_ROUTE)
    expect(loginRequests).toHaveLength(1)
    expect(JSON.parse(loginRequests[0].body as string)).toEqual({ email: user.email, password: 'password' })
  })

  it('F26 — retour au scan après connexion (parcours apprenant 8)', async () => {
    mockFetch({
      'GET /api/me': json(401, {}),
      [LOGIN_ROUTE]: json(200, { user: studentUser }),
    })
    const router = renderApp('/scan?seance=1&code=abc')
    await waitFor(() => expect(currentPath(router)).toBe('/login?redirect=%2Fscan%3Fseance%3D1%26code%3Dabc'))

    await submitLoginForm(studentUser.email, 'password')

    await waitFor(() => expect(currentPath(router)).toBe('/scan?seance=1&code=abc'))
    expect(await screen.findByText('Page de scan')).toBeInTheDocument()
  })

  it.each(['//evil.com', 'https://evil.com', '/\\evil.com', 'javascript:alert(1)'])(
    'F27 — le redirect dangereux %s est ignoré',
    async (dangerousRedirect) => {
      const assign = stubLocation('/login')
      mockFetch({
        'GET /api/me': json(401, {}),
        [LOGIN_ROUTE]: json(200, { user: trainerUser }),
      })
      const router = renderApp(`/login?redirect=${encodeURIComponent(dangerousRedirect)}`)

      await submitLoginForm(trainerUser.email, 'password')

      await waitFor(() => expect(currentPath(router)).toBe('/formateur'))
      expect(assign).not.toHaveBeenCalled()
    },
  )

  it("F28 — un utilisateur déjà connecté qui ouvre /login va vers l'accueil de son rôle", async () => {
    const fetchMock = mockFetch({ 'GET /api/me': json(200, { user: adminUser }) })

    const router = renderApp('/login')

    await waitFor(() => expect(currentPath(router)).toBe('/admin'))
    expect(getRequestsTo(fetchMock, LOGIN_ROUTE)).toHaveLength(0)
  })

  it('F29 — un utilisateur déjà connecté qui ouvre /login?redirect=… va vers ce chemin', async () => {
    mockFetch({ 'GET /api/me': json(200, { user: studentUser }) })

    const router = renderApp('/login?redirect=%2Fapprenant%2Fhistorique')

    await waitFor(() => expect(currentPath(router)).toBe('/apprenant/historique'))
  })
})

describe('pages/LoginPage — envoi et erreurs', () => {
  it("F30 — le bouton est désactivé pendant l'envoi, puis réactivé après une erreur", async () => {
    const loginResponse = pendingReply()
    mockFetch({ 'GET /api/me': json(401, {}), [LOGIN_ROUTE]: loginResponse.reply })
    renderApp('/login')

    await submitLoginForm('a@b.fr', 'mauvais')

    await waitFor(() => expect(getLoginForm().submitButton).toBeDisabled())
    await loginResponse.resolveWith(json(401, { message: WRONG_CREDENTIALS }))
    await waitFor(() => expect(getLoginForm().submitButton).toBeEnabled())
  })

  it("F31 — un double envoi n'envoie qu'une requête de connexion", async () => {
    const loginResponse = pendingReply()
    const fetchMock = mockFetch({ 'GET /api/me': json(401, {}), [LOGIN_ROUTE]: loginResponse.reply })
    renderApp('/login')
    await screen.findByLabelText(/mot de passe/i)
    const { emailInput, passwordInput, submitButton } = getLoginForm()
    fireEvent.change(emailInput, { target: { value: 'a@b.fr' } })
    fireEvent.change(passwordInput, { target: { value: 'password' } })
    const form = submitButton.closest('form') as HTMLFormElement

    fireEvent.submit(form)
    fireEvent.submit(form)

    await loginResponse.resolveWith(json(200, { user: studentUser }))
    await waitFor(() => expect(getRequestsTo(fetchMock, LOGIN_ROUTE)).toHaveLength(1))
  })

  it("F32 — 401 avec message : le message de l'API s'affiche, sans redirection", async () => {
    const assign = stubLocation('/login')
    mockFetch({ 'GET /api/me': json(401, {}), [LOGIN_ROUTE]: json(401, { message: WRONG_CREDENTIALS }) })
    const router = renderApp('/login')

    await submitLoginForm('a@b.fr', 'mauvais')

    expect(await screen.findByRole('alert')).toHaveTextContent(WRONG_CREDENTIALS)
    expect(router.state.location.pathname).toBe('/login')
    expect(assign).not.toHaveBeenCalled()
    expect(getLoginForm().emailInput).toHaveValue('a@b.fr')
  })

  it('F33 — 401 sans message : repli sur « Identifiants incorrects. »', async () => {
    mockFetch({
      'GET /api/me': json(401, {}),
      [LOGIN_ROUTE]: () => new Response('', { status: 401, headers: { 'Content-Type': 'application/json' } }),
    })
    renderApp('/login')

    await submitLoginForm('a@b.fr', 'mauvais')

    expect(await screen.findByRole('alert')).toHaveTextContent(WRONG_CREDENTIALS)
  })

  it("F34 — compte désactivé : le message de l'API s'affiche tel quel", async () => {
    const disabledMessage = "Ce compte est désactivé. Contactez l'administration."
    mockFetch({ 'GET /api/me': json(401, {}), [LOGIN_ROUTE]: json(401, { message: disabledMessage }) })
    renderApp('/login')

    await submitLoginForm('a@b.fr', 'password')

    expect(await screen.findByRole('alert')).toHaveTextContent(disabledMessage)
  })

  it('F35 — 429 : « Trop de tentatives. Réessayez dans quelques minutes. »', async () => {
    mockFetch({ 'GET /api/me': json(401, {}), [LOGIN_ROUTE]: json(429, {}) })
    renderApp('/login')

    await submitLoginForm('a@b.fr', 'password')

    expect(await screen.findByRole('alert')).toHaveTextContent('Trop de tentatives. Réessayez dans quelques minutes.')
  })

  it('F36 — erreur réseau : le message réseau s’affiche', async () => {
    mockFetch({ 'GET /api/me': json(401, {}), [LOGIN_ROUTE]: networkError() })
    renderApp('/login')

    await submitLoginForm('a@b.fr', 'password')

    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE)
  })

  it("F37 — une nouvelle tentative après une erreur efface l'ancien message et peut réussir", async () => {
    mockFetch({
      'GET /api/me': json(401, {}),
      [LOGIN_ROUTE]: [json(401, { message: WRONG_CREDENTIALS }), json(200, { user: trainerUser })],
    })
    const router = renderApp('/login')
    await submitLoginForm('f1@esign.fr', 'mauvais')
    await screen.findByText(WRONG_CREDENTIALS)

    await submitLoginForm('f1@esign.fr', 'password')

    await waitFor(() => expect(currentPath(router)).toBe('/formateur'))
    expect(screen.queryByText(WRONG_CREDENTIALS)).not.toBeInTheDocument()
  })
})
