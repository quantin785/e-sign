import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { beforeSave, hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import Enrollment from '#models/enrollment'
import Seance from '#models/seance'
import Emargement from '#models/emargement'

export const USER_ROLES = ['ADMIN', 'FORMATEUR', 'APPRENANT'] as const
export type UserRole = (typeof USER_ROLES)[number]

/**
 * Utilisateur tel que l'API le renvoie (contrat de plan.md, section 4).
 */
export type ApiUser = {
  id: number
  email: string
  firstName: string
  lastName: string
  role: UserRole
}

/**
 * Connexion par e-mail ; le mot de passe est haché automatiquement à l'enregistrement.
 */
const AuthFinder = withAuthFinder(hash, {
  uids: ['email'],
  passwordColumnName: 'passwordHash',
})

export default class User extends compose(UserSchema, AuthFinder) {
  @hasMany(() => Enrollment)
  declare enrollments: HasMany<typeof Enrollment>

  @hasMany(() => Emargement)
  declare emargements: HasMany<typeof Emargement>

  /**
   * Séances dont l'utilisateur est le formateur.
   */
  @hasMany(() => Seance, { foreignKey: 'trainerId' })
  declare trainedSeances: HasMany<typeof Seance>

  /**
   * L'e-mail est toujours stocké en minuscules et sans espaces autour,
   * comme celui saisi à la connexion.
   */
  @beforeSave()
  static normalizeEmail(user: User) {
    if (user.$dirty.email) user.email = user.email.trim().toLowerCase()
  }

  /**
   * Compare le mot de passe saisi au mot de passe haché.
   * Un compte sans mot de passe (prévu pour le lien magique) refuse toujours.
   */
  async verifyPassword(plainPassword: string) {
    if (!this.passwordHash) {
      // On hache quand même : la réponse prend le même temps qu'avec un mot de passe.
      await hash.make(plainPassword)
      return false
    }
    return super.verifyPassword(plainPassword)
  }

  /**
   * Données publiques de l'utilisateur, seules renvoyées par l'API
   * (jamais le mot de passe, l'état du compte ni les dates).
   */
  toApiJson(): ApiUser {
    return {
      id: this.id,
      email: this.email,
      firstName: this.firstName,
      lastName: this.lastName,
      role: this.role,
    }
  }
}
