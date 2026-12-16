import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AuthProvider, useAuth } from './AuthContext'
import {
  NETWORK_ERROR_MESSAGE,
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
} from '../test/fixtures'

/** Affiche l'état du contexte et donne accès à login / logout par des boutons. */
function AuthProbe() {
  const { user, isLoading, loadError, login, logout } = useAuth()

  return (
    <div>
      <p data-testid="loading">{isLoading ? 'chargement' : 'prêt'}</p>
      <p data-testid="user">{user?.firstName ?? 'aucun'}</p>
      <p data-testid="load-error">{loadError ?? ''}</p>
      <button onClick={() => login('f1@x.fr', 'password').catch(() => {})}>Test : se connecter</button>
      <button onClick={() => logout().catch(() => {})}>Test : se déconnecter</button>
    </div>
  )
}

function renderWithAuth() {
  return render(
    <AuthProvider>
      <AuthProbe />
    </AuthProvider>,
  )
}

describe('auth/AuthContext', () => {
  it("F1 — au montage, GET /api/me en 200 donne l'utilisateur connecté", async () => {
    const fetchMock = mockFetch({ 'GET /api/me': json(200, { user: adminUser }) })

    renderWithAuth()

    expect(screen.getByTestId('loading')).toHaveTextContent('chargement')
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('prêt'))
    expect(screen.getByTestId('user')).toHaveTextContent(adminUser.firstName)
    expect(getRequestsTo(fetchMock, 'GET /api/me')).toHaveLength(1)
  })

  it('F2 — /api/me en 401 donne user = null, sans redirection ni erreur affichée', async () => {
    const assign = stubLocation('/formateur')
    mockFetch({ 'GET /api/me': json(401, {}) })

    renderWithAuth()

    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('prêt'))
    expect(screen.getByTestId('user')).toHaveTextContent('aucun')
    expect(screen.getByTestId('load-error')).toBeEmptyDOMElement()
    expect(assign).not.toHaveBeenCalled()
  })

  it('F3 — une erreur réseau au démarrage affiche le message réseau et un bouton « Réessayer » qui relance /api/me', async () => {
    const fetchMock = mockFetch({ 'GET /api/me': [networkError(), json(200, { user: studentUser })] })
    renderWithAuth()
    const retryButton = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.getAllByText(NETWORK_ERROR_MESSAGE).length).toBeGreaterThan(0)

    fireEvent.click(retryButton)

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent(studentUser.firstName))
    expect(screen.queryByText(NETWORK_ERROR_MESSAGE)).not.toBeInTheDocument()
    expect(getRequestsTo(fetchMock, 'GET /api/me')).toHaveLength(2)
  })

  it("F4 — login() met à jour l'utilisateur à partir de la réponse, sans rien stocker localement", async () => {
    setXsrfCookie('tok')
    mockFetch({
      'GET /api/me': json(401, {}),
      'POST /api/auth/login': json(200, { user: trainerUser }),
    })
    renderWithAuth()
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('prêt'))

    fireEvent.click(screen.getByRole('button', { name: 'Test : se connecter' }))

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent(trainerUser.firstName))
    expect(localStorage).toHaveLength(0)
    expect(sessionStorage).toHaveLength(0)
  })

  // Décision du ticket : si l'API de déconnexion échoue (session déjà expirée ou réseau),
  // l'utilisateur est vidé quand même, sans redirection en boucle.
  it.each([
    ['204', noContent()],
    ['401 (session déjà expirée)', json(401, {})],
    ['erreur réseau', networkError()],
  ] as [string, Reply][])("F5 — logout() appelle l'API puis vide l'utilisateur (réponse %s)", async (_label, logoutReply) => {
    const assign = stubLocation('/admin')
    setXsrfCookie('tok')
    const fetchMock = mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'POST /api/auth/logout': logoutReply,
    })
    renderWithAuth()
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent(adminUser.firstName))

    fireEvent.click(screen.getByRole('button', { name: 'Test : se déconnecter' }))

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('aucun'))
    expect(getRequestsTo(fetchMock, 'POST /api/auth/logout')).toHaveLength(1)
    expect(assign).not.toHaveBeenCalled()
  })
})
