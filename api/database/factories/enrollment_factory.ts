import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import Enrollment from '#models/enrollment'

/**
 * Inscriptions de test, actives par défaut.
 * `userId` et `classroomId` sont à fournir avec `merge`.
 */
export const EnrollmentFactory = factory
  .define(Enrollment, async () => {
    return {
      status: 'ACTIVE' as const,
      enrolledAt: DateTime.now().minus({ months: 1 }),
      leftAt: null,
    }
  })
  .build()
