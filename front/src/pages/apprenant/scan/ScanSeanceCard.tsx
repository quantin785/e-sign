import type { Seance } from '../../../api/types'
import { CalendarIcon, PeopleIcon, PinIcon } from '../../../components/seance/ScanIcons'
import '../../../components/seance/seance.css'
import { formatSeanceSchedule } from './scanSchedule'

/** Carte de la séance scannée (maquette 1.2) : titre, horaires, salle, formateur et classe. */
export function ScanSeanceCard({ seance }: { seance: Seance }) {
  const trainerName = `${seance.trainer.firstName} ${seance.trainer.lastName}`

  return (
    <article className="scan-card">
      <div className="scan-card__title-line">
        <h2 className="scan-card__title">{seance.title}</h2>
        {/* Le scan n'aboutit que pour une séance ouverte : le badge reflète la réponse de l'API. */}
        {seance.status === 'OPEN' && <span className="scan-card__badge">En cours</span>}
      </div>
      <p className="scan-card__line">
        <CalendarIcon />
        {formatSeanceSchedule(seance)}
      </p>
      {/* La salle est affichée telle quelle : elle contient déjà « Salle » (ex. « Salle B12 »). */}
      <p className="scan-card__line">
        <PinIcon />
        {seance.location}
      </p>
      <p className="scan-card__line">
        <PeopleIcon />
        {`${trainerName} · ${seance.classroom.name}`}
      </p>
    </article>
  )
}
