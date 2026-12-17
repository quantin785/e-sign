import type Seance from '#models/seance'

/**
 * Séance telle que l'API la renvoie (type `Seance` du contrat de plan.md, section 4).
 */
export type ApiSeance = {
  id: number
  title: string
  startsAt: string
  endsAt: string
  location: string
  status: Seance['status']
  classroom: { id: number; name: string }
  trainer: { id: number; firstName: string; lastName: string }
  rollCallValidatedAt: string | null
  closedAt: string | null
}

/**
 * Convertit une séance en JSON de l'API, champ par champ (jamais le modèle brut).
 * Les relations `classroom` et `trainer` doivent être préchargées.
 */
export function toApiSeance(seance: Seance): ApiSeance {
  return {
    id: seance.id,
    title: seance.title,
    startsAt: seance.startsAt.toISO()!,
    endsAt: seance.endsAt.toISO()!,
    location: seance.location,
    status: seance.status,
    classroom: { id: seance.classroom.id, name: seance.classroom.name },
    trainer: {
      id: seance.trainer.id,
      firstName: seance.trainer.firstName,
      lastName: seance.trainer.lastName,
    },
    rollCallValidatedAt: seance.rollCallValidatedAt?.toISO() ?? null,
    closedAt: seance.closedAt?.toISO() ?? null,
  }
}
