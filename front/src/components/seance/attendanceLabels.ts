import type { AttendanceStatus } from '../../api/types'

/** Libellés français des statuts d'appel, dans l'ordre d'affichage des boutons. */
export const attendanceLabels: Record<AttendanceStatus, string> = {
  PRESENT: 'Présent',
  LATE: 'Retard',
  ABSENT: 'Absent',
  EXCUSED: 'Excusé',
}
