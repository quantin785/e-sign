import { apiGet } from './client'
import type { Emargement, Seance } from './types'

export type PlanningEnrollmentStatus = 'ACTIVE' | 'LEFT' | 'DONE'

export type PlanningEnrollment = {
  id: number
  student: { id: number; firstName: string; lastName: string }
  status: PlanningEnrollmentStatus
  emargement: Emargement | null
}

export type PlanningSeance = Seance & { canAct: boolean }
export type PlanningSeancesResponse = { seances: PlanningSeance[] }
export type PlanningSeanceDetailResponse = { seance: Seance; enrollments: PlanningEnrollment[]; canAct: boolean }

export type PlanningRange = { from?: string; to?: string }

/** Charge les séances du formateur connecté pour une période. */
export function listSeances(range: PlanningRange = {}) {
  const params = new URLSearchParams()
  if (range.from) params.set('from', range.from)
  if (range.to) params.set('to', range.to)
  const query = params.toString()
  return apiGet<PlanningSeancesResponse>(`/planning/seances${query ? `?${query}` : ''}`)
}

/** Charge une séance et ses inscrits ACTIVE avec leurs émargements. */
export function getSeance(seanceId: number) {
  return apiGet<PlanningSeanceDetailResponse>(`/planning/seances/${seanceId}`)
}
