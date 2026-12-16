import { apiGet } from './client'
import type { AttendanceStatus, SeanceStatus } from './types'

export type StudentHistoryItem = {
  emargementId: number
  seance: {
    id: number
    title: string
    startsAt: string
    endsAt: string
    status: SeanceStatus
  }
  status: AttendanceStatus
  finalStatus: AttendanceStatus | null
  signedAt: string | null
}

/** Charge uniquement l'historique de l'apprenant connecté. */
export function getStudentHistory() {
  return apiGet<{ history: StudentHistoryItem[] }>('/me/emargements')
}
