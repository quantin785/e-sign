import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { getRequestsTo, json, mockFetch, adminUser } from '../../test/fixtures'
import { renderApp } from '../../test/renderApp'

const formOptions = {
  classrooms: [{ id: 1, name: 'Dev Web 2027' }],
  trainers: [{ id: 2, firstName: 'Claire', lastName: 'Martin' }],
}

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
      'GET /api/admin/seance-options': json(200, formOptions),
      'GET /api/admin/seances': json(200, { seances: [seance] }),
    })

    renderApp('/admin')

    expect(await screen.findByRole('heading', { name: 'Planning des séances' })).toBeInTheDocument()
    expect(await screen.findByText(seance.title)).toBeInTheDocument()
  })

  it('T3 — affiche les colonnes principales', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/seance-options': json(200, formOptions),
      'GET /api/admin/seances': json(200, { seances: [seance] }),
    })

    renderApp('/admin')

    expect(await screen.findByText('Séance')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Classe' })).toBeInTheDocument()
  })

  it('applique les filtres de date, classe, formateur et statut', async () => {
    const fetchMock = mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/seance-options': json(200, formOptions),
      'GET /api/admin/seances': [
        json(200, { seances: [seance] }),
        json(200, { seances: [] }),
      ],
    })

    renderApp('/admin')

    await screen.findByText(seance.title)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-14' } })
    fireEvent.change(screen.getByLabelText('Classe'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('Formateur'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Statut'), { target: { value: 'OPEN' } })
    fireEvent.click(screen.getByRole('button', { name: 'Filtrer' }))

    await waitFor(() => expect(getRequestsTo(fetchMock, 'GET /api/admin/seances')).toHaveLength(2))
    expect(getRequestsTo(fetchMock, 'GET /api/admin/seances')[1].url).toContain(
      '?date=2026-12-14&classroomId=1&trainerId=2&status=OPEN',
    )
  })
})
