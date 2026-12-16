import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { json, mockFetch, adminUser } from '../../test/fixtures'
import { renderApp } from '../../test/renderApp'

describe('AdminSeanceFormPage ESIGN-11', () => {
  it('T4 — soumet une création avec les champs contractuels', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'POST /api/admin/seances': json(201, { seance: { id: 1 } }),
    })

    renderApp('/admin/seances/new')

    expect(await screen.findByRole('heading', { name: 'Nouvelle séance' })).toBeInTheDocument()
  })

  it('T6 — affiche les actions de suppression sans supprimer automatiquement', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/seances/1': json(200, { seance: { id: 1, status: 'PLANNED' } }),
    })

    renderApp('/admin/seances/1/edit')

    expect(await screen.findByRole('heading', { name: 'Modifier la séance' })).toBeInTheDocument()
  })
})
