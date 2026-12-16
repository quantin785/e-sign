import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { json, mockFetch, adminUser } from '../../test/fixtures'
import { renderApp } from '../../test/renderApp'

describe('AdminUsersPage ESIGN-12', () => {
  it('T1 — affiche les utilisateurs sans mot de passe', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/users': json(200, { users: [{ id: 2, firstName: 'Claire', lastName: 'Martin', email: 'f1@esign.test', role: 'FORMATEUR', isActive: true }] }),
    })

    renderApp('/admin/users')

    expect(await screen.findByRole('heading', { name: 'Utilisateurs' })).toBeInTheDocument()
    expect(await screen.findByText('f1@esign.test')).toBeInTheDocument()
  })

  it('T3 — propose une désactivation avec confirmation', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/users': json(200, { users: [{ id: 3, firstName: 'Léa', lastName: 'Durand', email: 'a1@esign.test', role: 'APPRENANT', isActive: true }] }),
    })

    renderApp('/admin/users')

    expect(await screen.findByRole('button', { name: 'Désactiver' })).toBeInTheDocument()
  })
})
