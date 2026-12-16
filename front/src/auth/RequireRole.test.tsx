import { render, screen, waitFor } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { Role, User } from '../api/types'
import { AuthProvider } from './AuthContext'
import { RequireRole } from './RequireRole'
import { adminUser, json, mockFetch, pendingReply, studentUser, trainerUser } from '../test/fixtures'

const PROTECTED_CONTENT = 'Contenu protégé'
const ACCESS_DENIED = 'Accès refusé.'

/**
 * Router mémoire minimal : une page de connexion et un groupe protégé par `RequireRole`,
 * avec les chemins utilisés par les tests.
 */
function renderGuardedRoute(initialEntry: string, roles: Role[]) {
  const router = createMemoryRouter(
    [
      { path: '/login', element: <p>Page de connexion</p> },
      {
        element: <RequireRole roles={roles} />,
        children: [
          { path: '/admin', element: <p>{PROTECTED_CONTENT}</p> },
          { path: '/formateur', element: <p>{PROTECTED_CONTENT}</p> },
          { path: '/scan', element: <p>{PROTECTED_CONTENT}</p> },
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  )
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  )
  return router
}

function currentPath(router: ReturnType<typeof createMemoryRouter>) {
  return router.state.location.pathname + router.state.location.search
}

function mockCurrentUser(user: User) {
  mockFetch({ 'GET /api/me': json(200, { user }) })
}

describe('auth/RequireRole', () => {
  it('F7 — pendant le chargement de /api/me, ni contenu ni redirection', async () => {
    const meResponse = pendingReply()
    mockFetch({ 'GET /api/me': meResponse.reply })
    const router = renderGuardedRoute('/admin', ['ADMIN'])

    expect(screen.getByText(/chargement/i)).toBeInTheDocument()
    expect(screen.queryByText(PROTECTED_CONTENT)).not.toBeInTheDocument()
    expect(screen.queryByText(ACCESS_DENIED)).not.toBeInTheDocument()
    expect(screen.queryByText('Page de connexion')).not.toBeInTheDocument()
    expect(currentPath(router)).toBe('/admin')

    await meResponse.resolveWith(json(200, { user: adminUser }))

    expect(await screen.findByText(PROTECTED_CONTENT)).toBeInTheDocument()
  })

  it("F8 — un visiteur non connecté est envoyé vers /login avec l'URL demandée encodée", async () => {
    mockFetch({ 'GET /api/me': json(401, {}) })

    const router = renderGuardedRoute('/scan?seance=1&code=abc', ['APPRENANT'])

    await waitFor(() => expect(currentPath(router)).toBe('/login?redirect=%2Fscan%3Fseance%3D1%26code%3Dabc'))
    expect(router.state.historyAction).toBe('REPLACE')
    expect(screen.queryByText(PROTECTED_CONTENT)).not.toBeInTheDocument()
  })

  it("F9 — l'apprenant qui ouvre /admin voit « Accès refusé. » et un lien vers /apprenant", async () => {
    mockCurrentUser(studentUser)

    const router = renderGuardedRoute('/admin', ['ADMIN'])

    expect(await screen.findByText(ACCESS_DENIED)).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/apprenant')
    expect(screen.queryByText(PROTECTED_CONTENT)).not.toBeInTheDocument()
    expect(currentPath(router)).toBe('/admin')
  })

  it('F10 — le formateur qui ouvre /admin voit « Accès refusé. » et un lien vers /formateur', async () => {
    mockCurrentUser(trainerUser)

    renderGuardedRoute('/admin', ['ADMIN'])

    expect(await screen.findByText(ACCESS_DENIED)).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/formateur')
    expect(screen.queryByText(PROTECTED_CONTENT)).not.toBeInTheDocument()
  })

  it('F11 — le formateur voit le contenu du groupe formateur', async () => {
    mockCurrentUser(trainerUser)

    renderGuardedRoute('/formateur', ['FORMATEUR', 'ADMIN'])

    expect(await screen.findByText(PROTECTED_CONTENT)).toBeInTheDocument()
    expect(screen.queryByText(ACCESS_DENIED)).not.toBeInTheDocument()
  })

  it("F12 — l'admin est accepté sur le groupe formateur", async () => {
    mockCurrentUser(adminUser)

    renderGuardedRoute('/formateur', ['FORMATEUR', 'ADMIN'])

    expect(await screen.findByText(PROTECTED_CONTENT)).toBeInTheDocument()
    expect(screen.queryByText(ACCESS_DENIED)).not.toBeInTheDocument()
  })

  it.each([
    ['ADMIN', adminUser, '/admin'],
    ['FORMATEUR', trainerUser, '/formateur'],
  ] as const)('F13 — le rôle %s est refusé sur le groupe apprenant (/scan), avec un lien vers %s', async (_role, user, homePath) => {
    mockCurrentUser(user)

    renderGuardedRoute('/scan?seance=1&code=abc', ['APPRENANT'])

    expect(await screen.findByText(ACCESS_DENIED)).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', homePath)
    expect(screen.queryByText(PROTECTED_CONTENT)).not.toBeInTheDocument()
  })
})
