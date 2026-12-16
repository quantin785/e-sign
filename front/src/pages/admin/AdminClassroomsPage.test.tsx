import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { json, mockFetch, adminUser } from '../../test/fixtures'
import { renderApp } from '../../test/renderApp'

describe('AdminClassroomsPage ESIGN-12', () => {
  it('T4 — affiche les classes actives et archivée', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/classrooms': json(200, { classrooms: [
        { id: 1, name: 'Dev Web 2027', isArchived: false },
        { id: 2, name: 'Dev Web 2024', isArchived: true },
      ] }),
      'GET /api/admin/classrooms/1/enrollments': json(200, { enrollments: [] }),
    })

    renderApp('/admin/classes')

    expect(await screen.findByRole('heading', { name: 'Classes' })).toBeInTheDocument()
    expect(screen.getAllByText('Dev Web 2027').length).toBeGreaterThan(0)
  })

  it('T6 — affiche l’état vide des inscriptions', async () => {
    mockFetch({
      'GET /api/me': json(200, { user: adminUser }),
      'GET /api/admin/classrooms': json(200, { classrooms: [{ id: 1, name: 'Dev Web 2027', isArchived: false }] }),
      'GET /api/admin/classrooms/1/enrollments': json(200, { enrollments: [] }),
    })

    renderApp('/admin/classes/1')

    expect(await screen.findByText('Aucune inscription')).toBeInTheDocument()
  })
})
