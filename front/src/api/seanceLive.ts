/**
 * Appels de la zone A (séance en direct) : l'appel et sa validation.
 * Les types de cette page sont propres à la zone A, donc déclarés ici (pas dans `types.ts`).
 */
import { apiGet, apiPost, apiPut } from './client'
import type { AttendanceStatus, Seance } from './types'

export type RollCallStudent = {
  id: number
  firstName: string
  lastName: string
  /** `null` : pas encore de statut enregistré. */
  status: AttendanceStatus | null
}

export type RollCall = {
  seance: Seance
  /** Inscrits actifs, triés par nom puis prénom. */
  students: RollCallStudent[]
  /** Calculé par le serveur : droit d'agir, séance non clôturée, appel non validé. */
  isEditable: boolean
}

export type RollCallEntry = { studentId: number; status: AttendanceStatus }

/** `GET /seances/:id/roll-call` : la séance, ses inscrits et les statuts déjà enregistrés. */
export function getRollCall(seanceId: number) {
  return apiGet<RollCall>(`/seances/${seanceId}/roll-call`)
}

/** `PUT /seances/:id/roll-call` : enregistre les statuts reçus (brouillon possible). */
export function updateRollCall(seanceId: number, entries: RollCallEntry[]) {
  return apiPut<RollCall>(`/seances/${seanceId}/roll-call`, { entries })
}

/** `POST /seances/:id/roll-call/validate` : valide l'appel (une seule fois). */
export function validateRollCall(seanceId: number) {
  return apiPost<RollCall>(`/seances/${seanceId}/roll-call/validate`)
}
