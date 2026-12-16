import { EnrollmentSchema } from '#database/schema'
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'
import Classroom from '#models/classroom'

/**
 * ACTIVE : suit la formation ; LEFT : l'a quittée ; DONE : l'a terminée.
 * Seules les inscriptions ACTIVE comptent pour l'appel et la signature.
 */
export const ENROLLMENT_STATUSES = ['ACTIVE', 'LEFT', 'DONE'] as const
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number]

/**
 * Inscription d'un apprenant dans une classe.
 */
export default class Enrollment extends EnrollmentSchema {
  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @belongsTo(() => Classroom)
  declare classroom: BelongsTo<typeof Classroom>
}
