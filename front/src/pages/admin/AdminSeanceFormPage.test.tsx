import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { getRequestsTo, json, mockFetch, adminUser, setXsrfCookie } from '../../test/fixtures'
import { renderApp } from '../../test/renderApp'

const formOptions = {
  classrooms: [{ id: 8, name: 'Développement Web' }],
  trainers: [{ id: 12, firstName: 'Claire', lastName: 'Martin' }],
}

const editableSeance = {
  id: 4,
  title: 'Algorithmique',
  startsAt: '2026-12-17T08:00:00.000Z',
  endsAt: '2026-12-17T10:00:00.000Z',
  location: 'Salle 101',
  status: 'PLANNED',
  classroom: { id: 8, name: 'Développement Web' },
  trainer: { id: 12, firstName: 'Claire', lastName: 'Martin' },
  rollCallValidatedAt: null,
  closedAt: null,
}

describe('AdminSeanceFormPage ESIGN-11', () => {
  it('affiche les noms des classes et formateurs et envoie leurs identifiants', async () => {
    setXsrfCookie('test-xsrf-token')
    const fetchMock = mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/seance-options': json(200, formOptions),
      'POST /api/admin/seances': json(201, { seance: { id: 1 } }),
    })

    renderApp('/admin/seances/new')

    expect(await screen.findByRole('heading', { name: 'Nouvelle séance' })).toBeInTheDocument()
    expect(await screen.findByRole('option', { name: 'Développement Web' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Claire Martin' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Intitulé de la séance'), { target: { value: 'Algorithmique' } })
    fireEvent.change(screen.getByLabelText('Classe'), { target: { value: '8' } })
    fireEvent.change(screen.getByLabelText('Formateur'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('Début'), { target: { value: '2026-12-17T09:00' } })
    fireEvent.change(screen.getByLabelText('Fin'), { target: { value: '2026-12-17T11:00' } })
    fireEvent.change(screen.getByLabelText('Salle ou lieu'), { target: { value: 'Salle 101' } })
    fireEvent.click(screen.getByRole('button', { name: 'Créer la séance' }))

    await waitFor(() => expect(getRequestsTo(fetchMock, 'POST /api/admin/seances')).toHaveLength(1))
    expect(getRequestsTo(fetchMock, 'POST /api/admin/seances')[0].body).toBe(JSON.stringify({
      title: 'Algorithmique',
      classroomId: 8,
      trainerId: 12,
      startsAt: '2026-12-17T09:00',
      endsAt: '2026-12-17T11:00',
      location: 'Salle 101',
    }))
  })

  it('T6 — affiche les actions de suppression sans supprimer automatiquement', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/seance-options': json(200, formOptions),
      'GET /api/admin/seances/4': json(200, { seance: editableSeance }),
    })

    renderApp('/admin/seances/4/edit')

    expect(await screen.findByRole('heading', { name: 'Modifier la séance' })).toBeInTheDocument()
    expect(await screen.findByRole('option', { name: 'Développement Web' })).toBeInTheDocument()
    expect(screen.getByLabelText('Classe')).toHaveValue('8')
    expect(screen.getByLabelText('Formateur')).toHaveValue('12')
    expect(screen.getByLabelText('Intitulé de la séance')).toHaveValue('Algorithmique')
  })

  it('rend une séance ouverte en lecture seule', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/seance-options': json(200, formOptions),
      'GET /api/admin/seances/4': json(200, { seance: { ...editableSeance, status: 'OPEN' } }),
    })

    renderApp('/admin/seances/4/edit')

    expect(await screen.findByText('Cette séance ne peut plus être modifiée.')).toBeInTheDocument()
    expect(screen.getByLabelText('Classe')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument()
  })
})
