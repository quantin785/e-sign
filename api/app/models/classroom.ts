import { ClassroomSchema } from '#database/schema'
import { hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import Enrollment from '#models/enrollment'
import Seance from '#models/seance'

/**
 * Classe (promotion) : des apprenants inscrits et ses séances.
 */
export default class Classroom extends ClassroomSchema {
  @hasMany(() => Enrollment)
  declare enrollments: HasMany<typeof Enrollment>

  @hasMany(() => Seance)
  declare seances: HasMany<typeof Seance>
}
