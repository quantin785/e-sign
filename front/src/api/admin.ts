import { apiGet, apiPatch, apiPost } from './client'

export type AdminUser = {
  id: number
  email: string
  firstName: string
  lastName: string
  role: 'ADMIN' | 'FORMATEUR' | 'APPRENANT'
  isActive: boolean
}

export type AdminClassroom = {
  id: number
  name: string
  startDate: string
  endDate: string
  isArchived: boolean
}

export type AdminEnrollment = {
  id: number
  status: 'ACTIVE' | 'LEFT' | 'DONE'
  enrolledAt: string
  leftAt: string | null
  user: AdminUser
}

/** Charge les utilisateurs avec filtres optionnels. */
export function listAdminUsers(filters: { search?: string; role?: string; isActive?: boolean } = {}) {
  const params = new URLSearchParams()
  if (filters.search) params.set('search', filters.search)
  if (filters.role) params.set('role', filters.role)
  if (filters.isActive !== undefined) params.set('isActive', String(filters.isActive))
  const query = params.toString()
  return apiGet<{ users: AdminUser[] }>(`/admin/users${query ? `?${query}` : ''}`)
}

/** Crée un utilisateur public. */
export function createAdminUser(input: { email: string; firstName: string; lastName: string; role: AdminUser['role']; password: string }) {
  return apiPost<{ user: AdminUser }>('/admin/users', input)
}

/** Désactive un utilisateur sans supprimer son historique. */
export function deactivateAdminUser(userId: number) {
  return apiPatch<{ user: AdminUser }>(`/admin/users/${userId}/deactivate`)
}

/** Charge les classes avec filtre archive optionnel. */
export function listAdminClassrooms(isArchived?: boolean) {
  const query = isArchived === undefined ? '' : `?isArchived=${String(isArchived)}`
  return apiGet<{ classrooms: AdminClassroom[] }>(`/admin/classrooms${query}`)
}

/** Charge les inscriptions d'une classe. */
export function listAdminEnrollments(classroomId: number) {
  return apiGet<{ enrollments: AdminEnrollment[] }>(`/admin/classrooms/${classroomId}/enrollments`)
}

/** Inscrit un apprenant actif dans une classe active. */
export function createAdminEnrollment(classroomId: number, userId: number) {
  return apiPost<{ enrollment: AdminEnrollment }>(`/admin/classrooms/${classroomId}/enrollments`, { userId })
}

/** Termine une inscription en LEFT ou DONE. */
export function endAdminEnrollment(enrollmentId: number, status: 'LEFT' | 'DONE') {
  return apiPatch<{ enrollment: AdminEnrollment }>(`/admin/enrollments/${enrollmentId}`, { status })
}
