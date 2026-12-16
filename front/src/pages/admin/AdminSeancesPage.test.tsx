import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { json, mockFetch, adminUser } from '../../test/fixtures'
import { renderApp } from '../../test/renderApp'

const seance = {
  id: 1,
  title: 'Algorithme avancé',
  startsAt: '2026-12-14T08:00:00.000Z',
  endsAt: '2026-12-14T11:30:00.000Z',
  location: 'Salle 101',
  status: 'OPEN',
  classroom: { id: 1, name: 'Dev Web 2027' },
  trainer: { id: 2, firstName: 'Claire', lastName: 'Martin' },
  rollCallValidatedAt: null,
  closedAt: null,
}

describe('AdminSeancesPage ESIGN-11', () => {
  it('T1 — affiche la liste admin après chargement', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/seances': json(200, { seances: [seance] }),
    })

    renderApp('/admin')

    expect(await screen.findByRole('heading', { name: 'Planning des séances' })).toBeInTheDocument()
    expect(screen.getByText(seance.title)).toBeInTheDocument()
  })

  it('T3 — affiche les colonnes principales', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/seances': json(200, { seances: [seance] }),
    })

    renderApp('/admin')

    expect(await screen.findByText('Séance')).toBeInTheDocument()
    expect(screen.getByText('Classe')).toBeInTheDocument()
  })
})
