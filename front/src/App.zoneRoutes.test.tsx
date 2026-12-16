import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { json, mockFetch, studentUser, trainerUser } from './test/fixtures'
import { currentPath, renderApp } from './test/renderApp'

// Simule un ticket de la zone B qui ajoute une page dans son fichier de routes,
// sans toucher à App.tsx.
vi.mock('./routes/planning', async (importOriginal) => {
  const original = await importOriginal<typeof import('./routes/planning')>()
  const { createElement } = await import('react')
  return {
    ...original,
    planningRoutes: [
      ...original.planningRoutes,
      { path: '/formateur/test-zone', element: createElement('p', null, 'Page de zone') },
    ],
  }
})

describe('App — routes ajoutées dans un fichier de zone', () => {
  it('F18 — une route ajoutée dans un fichier de zone est servie sous le bon layout, sans toucher App.tsx', async () => {
    mockFetch({ 'GET /api/me': json(200, { user: trainerUser }) })

    renderApp('/formateur/test-zone')

    expect(await screen.findByText('Page de zone')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Déconnexion' })).toBeInTheDocument()
  })

  it('F19 — la même route de zone refuse l’apprenant', async () => {
    mockFetch({ 'GET /api/me': json(200, { user: studentUser }) })

    renderApp('/formateur/test-zone')

    expect(await screen.findByText('Accès refusé.')).toBeInTheDocument()
    expect(screen.queryByText('Page de zone')).not.toBeInTheDocument()
  })

  it('F19 — la même route de zone envoie le visiteur vers la connexion', async () => {
    mockFetch({ 'GET /api/me': json(401, {}) })

    const router = renderApp('/formateur/test-zone')

    await waitFor(() => expect(currentPath(router)).toBe('/login?redirect=%2Fformateur%2Ftest-zone'))
    expect(screen.queryByText('Page de zone')).not.toBeInTheDocument()
  })
})
