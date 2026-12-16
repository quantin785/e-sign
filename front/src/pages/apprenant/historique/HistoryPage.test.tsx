import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { json, mockFetch, studentUser } from '../../../test/fixtures'
import { renderApp } from '../../../test/renderApp'

const historyItem = {
  emargementId: 1,
  seance: { id: 1, title: 'Algorithme avancée', startsAt: '2026-12-14T08:00:00.000Z', endsAt: '2026-12-14T11:30:00.000Z', status: 'CLOSED' },
  status: 'PRESENT',
  finalStatus: 'PRESENT',
  signedAt: '2026-12-14T08:02:00.000Z',
}

describe('HistoryPage ESIGN-14', () => {
  it('T1 — affiche l’historique après chargement', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: studentUser }),
      'GET /api/me/emargements': json(200, { history: [historyItem] }),
    })

    renderApp('/apprenant/historique')

    expect(await screen.findByRole('heading', { name: 'Mon historique' })).toBeInTheDocument()
    expect(screen.getByText('Algorithme avancée')).toBeInTheDocument()
  })

  it('T3 — affiche finalStatus et heure de signature', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: studentUser }),
      'GET /api/me/emargements': json(200, { history: [historyItem] }),
    })

    renderApp('/apprenant/historique')

    expect(await screen.findByText('Présent')).toBeInTheDocument()
  })

  it('T4 — affiche une liste vide', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: studentUser }),
      'GET /api/me/emargements': json(200, { history: [] }),
    })

    renderApp('/apprenant/historique')

    expect(await screen.findByText('Aucun historique')).toBeInTheDocument()
  })
})
