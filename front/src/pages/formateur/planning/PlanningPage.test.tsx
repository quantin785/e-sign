import { describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { json, mockFetch, trainerUser } from '../../../test/fixtures'
import { renderApp } from '../../../test/renderApp'

const seance = {
  id: 1,
  title: 'Développement web : API REST',
  startsAt: '2026-12-16T08:50:00.000Z',
  endsAt: '2026-12-16T10:50:00.000Z',
  location: 'Salle 101',
  status: 'PLANNED',
  classroom: { id: 1, name: 'Développeur web 2026' },
  trainer: { id: 2, firstName: 'Claire', lastName: 'Martin' },
  rollCallValidatedAt: null,
  closedAt: null,
}

describe('PlanningPage ESIGN-04', () => {
  it('T1 — affiche les séances après chargement', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: trainerUser }),
      'GET /api/planning/seances': json(200, { seances: [seance] }),
    })

    renderApp('/formateur')

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Mon emploi du temps' })).toBeInTheDocument())
    expect(screen.getByText(seance.title)).toBeInTheDocument()
  })

  it('T2 — affiche une erreur réseau avec Réessayer', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: trainerUser }),
      'GET /api/planning/seances': [() => Promise.reject(new TypeError('Failed to fetch')), json(200, { seances: [seance] })],
    })

    renderApp('/formateur')

    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  it('T3 — affiche une liste vide', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: trainerUser }),
      'GET /api/planning/seances': json(200, { seances: [] }),
    })

    renderApp('/formateur')

    expect(await screen.findByText('Aucune séance planifiée.')).toBeInTheDocument()
  })
})
