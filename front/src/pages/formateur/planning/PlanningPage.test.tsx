import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { getRequestsTo, json, mockFetch, trainerUser } from '../../../test/fixtures'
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
  canAct: true,
}

describe('PlanningPage ESIGN-04', () => {
  afterEach(() => vi.useRealTimers())

  it('T1 — affiche les séances après chargement', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-17T10:00:00Z'))
    const fetchMock = mockFetch({
      'GET /api/me': json(200, { user: trainerUser }),
      'GET /api/planning/seances': json(200, { seances: [seance] }),
    })

    renderApp('/formateur')

    expect(await screen.findByRole('heading', { name: 'Mon emploi du temps' })).toBeInTheDocument()
    expect(await screen.findByText(seance.title)).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /mercredi.*16 déc/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /faire l'appel/i })).toHaveAttribute(
      'href',
      '/formateur/seances/1/appel'
    )
    const planningRequest = getRequestsTo(fetchMock, 'GET /api/planning/seances')[0]
    const range = new URL(planningRequest.url, 'http://localhost').searchParams
    expect(range.get('from')).toBe('2026-12-13T23:00:00.000Z')
    expect(range.get('to')).toBe('2026-12-18T22:59:59.999Z')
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

    expect(await screen.findByText('Aucune séance planifiée cette semaine.')).toBeInTheDocument()
  })
})
