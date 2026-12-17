import type { AttendanceStatus } from '../../api/types'
import { attendanceLabels } from './attendanceLabels'
import './seance.css'

type AttendanceStatusPickerProps = {
  /** Statut choisi, `null` si aucun. */
  value: AttendanceStatus | null
  onChange: (status: AttendanceStatus) => void
  /** Lecture seule : les boutons sont désactivés. */
  disabled: boolean
  /** Nom lu par les lecteurs d'écran, ex. « Statut de Léa Adam ». */
  groupLabel?: string
}

const STATUSES = Object.keys(attendanceLabels) as AttendanceStatus[]

/** Quatre boutons (Présent, Retard, Absent, Excusé) pour donner un statut à un apprenant. */
export function AttendanceStatusPicker({ value, onChange, disabled, groupLabel }: AttendanceStatusPickerProps) {
  return (
    <div className="status-picker" role="group" aria-label={groupLabel}>
      {STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          className={`status-picker__button status-picker__button--${status.toLowerCase()}`}
          aria-pressed={value === status}
          disabled={disabled}
          onClick={() => onChange(status)}
        >
          {attendanceLabels[status]}
        </button>
      ))}
    </div>
  )
}
