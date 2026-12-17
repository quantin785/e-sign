import type { Seance } from '../../../api/types'
import '../../../components/seance/seance.css'
import { formatSeanceSchedule } from './scanSchedule'

/** Carte de la séance sur l'écran d'erreur (maquette 1.4) : titre, jour, horaires, salle et formateur. */
export function ScanRefusedSeanceCard({ seance }: { seance: Seance }) {
  const { firstName, lastName } = seance.trainer

  return (
    <article className="scan-card">
      <h2 className="scan-card__title">{seance.title}</h2>
      <p className="scan-card__line">{`${formatSeanceSchedule(seance)} · ${seance.location}`}</p>
      <p className="scan-card__line">{`Formateur : ${firstName} ${lastName}`}</p>
    </article>
  )
}
