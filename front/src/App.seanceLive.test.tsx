import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { json, mockFetch, studentUser, trainerUser } from './test/fixtures'
import { currentPath, renderApp } from './test/renderApp'

// Simule les pages de la zone A (scan et QR plein écran) dans leur fichier de routes.
vi.mock('./routes/seanceLive', async (importOriginal) => {
  const original = await importOriginal<typeof import('./routes/seanceLive')>()
  const { createElement } = await import('react')
  return {
    ...original,
    seanceLiveStudentRoutes: [{ path: '/scan', element: createElement('p', null, 'Page de scan') }],
    seanceLiveFullscreenRoutes: [
      { path: '/formateur/seances/:id/qr', element: createElement('p', null, 'QR plein écran') },
    ],
  }
})

// Simule la page de suivi : on vérifie la route, son layout et ses droits, pas la page.
vi.mock('./pages/formateur/seance/SeanceLivePage', async () => {
  const { createElement } = await import('react')
  return { SeanceLivePage: () => createElement('p', null, 'Page de suivi') }
})

const SUIVI_PATH = '/formateur/seances/1/suivi'

describe('App — routes de la zone A', () => {
  it("F20 — l'apprenant voit /scan sous le layout apprenant", async () => {
    mockFetch({ 'GET /api/me': json(200, { user: studentUser }) })

    renderApp('/scan?seance=1&code=abc')

    expect(await screen.findByText('Page de scan')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Déconnexion' })).toBeInTheDocument()
  })

  it('F20 — le formateur voit le QR plein écran sans en-tête', async () => {
    mockFetch({ 'GET /api/me': json(200, { user: trainerUser }) })

    renderApp('/formateur/seances/1/qr')

    expect(await screen.findByText('QR plein écran')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Déconnexion' })).not.toBeInTheDocument()
  })

  it("F20 — l'apprenant qui ouvre le QR plein écran voit « Accès refusé. »", async () => {
    mockFetch({ 'GET /api/me': json(200, { user: studentUser }) })

    renderApp('/formateur/seances/1/qr')

    expect(await screen.findByText('Accès refusé.')).toBeInTheDocument()
    expect(screen.queryByText('QR plein écran')).not.toBeInTheDocument()
  })

  it('T55 — le formateur voit la page de suivi dans son layout', async () => {
    mockFetch({ 'GET /api/me': json(200, { user: trainerUser }) })

    renderApp(SUIVI_PATH)

    expect(await screen.findByText('Page de suivi')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Déconnexion' })).toBeInTheDocument()
  })

  it("T55 — l'apprenant qui ouvre la page de suivi voit « Accès refusé. »", async () => {
    mockFetch({ 'GET /api/me': json(200, { user: studentUser }) })

    renderApp(SUIVI_PATH)

    expect(await screen.findByText('Accès refusé.')).toBeInTheDocument()
    expect(screen.queryByText('Page de suivi')).not.toBeInTheDocument()
  })

  it('T55 — le visiteur est renvoyé vers la connexion, avec le retour vers la page de suivi', async () => {
    mockFetch({ 'GET /api/me': json(401, {}) })

    const router = renderApp(SUIVI_PATH)

    await waitFor(() =>
      expect(currentPath(router)).toBe('/login?redirect=%2Fformateur%2Fseances%2F1%2Fsuivi'),
    )
    expect(screen.queryByText('Page de suivi')).not.toBeInTheDocument()
  })
})
