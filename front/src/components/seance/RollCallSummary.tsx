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

// « Sans statut » n'est pas une carte : la page l'affiche à part, seulement s'il en reste.
const COUNTERS: { key: Exclude<keyof RollCallCounts, 'withoutStatus'>; label: string }[] = [
  { key: 'present', label: 'Présents' },
  { key: 'late', label: 'En retard' },
  { key: 'absent', label: 'Absents' },
  { key: 'excused', label: 'Excusés' },
  { key: 'enrolled', label: 'Inscrits' },
]

/** Une ligne de cartes de compteurs de l'appel (affichage seul). */
export function RollCallSummary({ counts }: RollCallSummaryProps) {
  return (
    <div className="roll-call-summary">
      {COUNTERS.map(({ key, label }) => (
        <div key={key} className={`roll-call-summary__card roll-call-summary__card--${key}`}>
          <strong className="roll-call-summary__value">{counts[key]}</strong>
          <span className="roll-call-summary__label">{label}</span>
        </div>
      ))}
    </div>
  )
}
