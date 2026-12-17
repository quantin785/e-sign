import { apiDelete, apiGet, apiPost, apiPut } from './client'
import type { Seance } from './types'

export type AdminSeanceFilters = {
  date?: string
  classroomId?: number
  trainerId?: number
  status?: 'PLANNED' | 'OPEN' | 'CLOSED'
}

export type AdminSeanceInput = {
  title: string
  classroomId: number
  trainerId: number
  startsAt: string
  endsAt: string
  location: string
}

export type AdminSeancesResponse = { seances: Seance[] }
export type AdminSeanceResponse = { seance: Seance }
export type AdminSeanceOptions = {
  classrooms: { id: number; name: string }[]
  trainers: { id: number; firstName: string; lastName: string }[]
}

/** Charge les classes et formateurs actifs proposés aux admins. */
export function getAdminSeanceOptions() {
  return apiGet<AdminSeanceOptions>('/admin/seance-options')
}

/** Charge une séance précise pour préremplir son formulaire d'édition. */
export function getAdminSeance(seanceId: number) {
  return apiGet<AdminSeanceResponse>(`/admin/seances/${seanceId}`)
}

/** Charge la liste admin des séances avec les filtres contractuels. */
export function listAdminSeances(filters: AdminSeanceFilters = {}) {
  const params = new URLSearchParams()
  if (filters.date) params.set('date', filters.date)
  if (filters.classroomId) params.set('classroomId', String(filters.classroomId))
  if (filters.trainerId) params.set('trainerId', String(filters.trainerId))
  if (filters.status) params.set('status', filters.status)
  const query = params.toString()
  return apiGet<AdminSeancesResponse>(`/admin/seances${query ? `?${query}` : ''}`)
}

/** Crée une séance administrée. */
export function createAdminSeance(input: AdminSeanceInput) {
  return apiPost<AdminSeanceResponse>('/admin/seances', input)
}

/** Modifie une séance administrée. */
export function updateAdminSeance(seanceId: number, input: AdminSeanceInput) {
  return apiPut<AdminSeanceResponse>(`/admin/seances/${seanceId}`, input)
}

/** Supprime une séance planifiée sans émargement ouvert ou clôturé. */
export function deleteAdminSeance(seanceId: number) {
  return apiDelete(`/admin/seances/${seanceId}`)
}
