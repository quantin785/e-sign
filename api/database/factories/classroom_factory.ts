import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import Classroom from '#models/classroom'

/**
 * Classes de test : en cours (commencée il y a un mois, finie dans six mois), non archivée.
 */
export const ClassroomFactory = factory
  .define(Classroom, async ({ faker }) => {
    return {
      name: `Classe ${faker.string.alphanumeric(6).toUpperCase()}`,
      startDate: DateTime.now().minus({ months: 1 }).startOf('day'),
      endDate: DateTime.now().plus({ months: 6 }).startOf('day'),
      isArchived: false,
    }
  })
  .build()
