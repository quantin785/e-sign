import './seance.css'

export type RollCallCounts = {
  present: number
  late: number
  absent: number
  excused: number
  withoutStatus: number
  enrolled: number
}

type RollCallSummaryProps = {
  counts: RollCallCounts
}

const COUNTERS: { key: keyof RollCallCounts; label: string }[] = [
  { key: 'present', label: 'Présents' },
  { key: 'late', label: 'En retard' },
  { key: 'absent', label: 'Absents' },
  { key: 'excused', label: 'Excusés' },
  { key: 'withoutStatus', label: 'Sans statut' },
  { key: 'enrolled', label: 'Inscrits' },
]

/** Cartes de compteurs de l'appel (affichage seul). */
export function RollCallSummary({ counts }: RollCallSummaryProps) {
  return (
    <div className="roll-call-summary">
      {COUNTERS.map(({ key, label }) => (
        <div key={key} className={`roll-call-summary__card roll-call-summary__card--${key}`}>
          <span className="roll-call-summary__label">{label}</span>
          <strong className="roll-call-summary__value">{counts[key]}</strong>
        </div>
      ))}
    </div>
  )
}
