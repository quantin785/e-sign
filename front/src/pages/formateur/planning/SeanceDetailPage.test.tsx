import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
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

describe('SeanceDetailPage ESIGN-04', () => {
  it('T4 — séance en cours affiche le lien vers l’appel', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: trainerUser }),
      'GET /api/planning/seances/1': json(200, { seance, enrollments: [], canAct: true }),
    })

    renderApp('/formateur/seances/1')

    expect(await screen.findByRole('link', { name: "Faire l'appel" })).toHaveAttribute('href', '/formateur/seances/1/appel')
  })

  it('T5 — séance passée ou future reste en lecture seule', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: trainerUser }),
      'GET /api/planning/seances/1': json(200, { seance, enrollments: [], canAct: false }),
    })

    renderApp('/formateur/seances/1')

    expect(await screen.findByText(seance.title)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: "Faire l'appel" })).not.toBeInTheDocument()
  })

  it('T6 — 403 affiche un refus sans données', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: trainerUser }),
      'GET /api/planning/seances/2': json(403, { message: 'Accès refusé.' }),
    })

    renderApp('/formateur/seances/2')

    expect(await screen.findByText('Accès refusé.')).toBeInTheDocument()
  })

  it('T7 — 404 affiche une séance introuvable', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: trainerUser }),
      'GET /api/planning/seances/999': json(404, { message: 'Séance introuvable.' }),
    })

    renderApp('/formateur/seances/999')

    expect(await screen.findByText('Séance introuvable.')).toBeInTheDocument()
  })
})
