import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import Seance from '#models/seance'

/**
 * Séances de test : demain, 2 h, `PLANNED`.
 * `classroomId` et `trainerId` sont à fournir avec `merge`
 * (attention : deux séances du même formateur ne peuvent pas se chevaucher).
 */
export const SeanceFactory = factory
  .define(Seance, async ({ faker }) => {
    const startsAt = DateTime.now().plus({ days: 1 }).startOf('hour')

    return {
      title: faker.lorem.words(3),
      startsAt,
      endsAt: startsAt.plus({ hours: 2 }),
      location: `Salle ${faker.number.int({ min: 1, max: 20 })}`,
      status: 'PLANNED' as const,
      rollCallValidatedAt: null,
      closedAt: null,
    }
  })
  .build()
