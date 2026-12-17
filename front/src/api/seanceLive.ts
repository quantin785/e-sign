/**
 * Appels de la zone A (séance en direct) : l'appel, sa validation et le QR tournant.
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

/** Ce qu'il faut pour afficher le QR au tableau (le secret du QR ne quitte jamais le serveur). */
export type QrDisplay = {
  seanceId: number
  /** Code de la fenêtre courante. */
  code: string
  /** Chemin à encoder dans le QR, ex. `/scan?seance=12&code=…` (le front ajoute l'origine). */
  scanPath: string
  /** Durée d'un code, en secondes. */
  rotationSeconds: number
  /** Secondes avant le prochain code, calculées par le serveur (1 à `rotationSeconds`). */
  secondsRemaining: number
  /** Fin de validité du QR (fin de la séance), en ISO. */
  expiresAt: string
}

/** `POST /seances/:id/qr` : affiche le QR de la séance (le crée la première fois) et renvoie le code courant. */
export function createQr(seanceId: number) {
  return apiPost<QrDisplay>(`/seances/${seanceId}/qr`)
}

/** `GET /seances/:id/qr/current` : code courant d'un QR déjà affiché. */
export function getCurrentQr(seanceId: number) {
  return apiGet<QrDisplay>(`/seances/${seanceId}/qr/current`)
}
