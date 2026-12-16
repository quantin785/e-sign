import { DateTime } from 'luxon'
import { SeanceSchema } from '#database/schema'
import { belongsTo, hasMany, hasOne } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany, HasOne } from '@adonisjs/lucid/types/relations'
import User from '#models/user'
import Classroom from '#models/classroom'
import QrCode from '#models/qr_code'
import Emargement from '#models/emargement'

/**
 * PLANNED : prévue ; OPEN : appel commencé ; CLOSED : clôturée, verrouillée.
 */
export const SEANCE_STATUSES = ['PLANNED', 'OPEN', 'CLOSED'] as const
export type SeanceStatus = (typeof SEANCE_STATUSES)[number]

/**
 * Le formateur peut ouvrir sa séance jusqu'à 15 min avant le début (faire l'appel en avance).
 */
export const CURRENT_SEANCE_MARGIN_MINUTES = 15

/**
 * Séance de cours d'une classe, animée par un formateur.
 */
export default class Seance extends SeanceSchema {
  @belongsTo(() => Classroom)
  declare classroom: BelongsTo<typeof Classroom>

  @belongsTo(() => User, { foreignKey: 'trainerId' })
  declare trainer: BelongsTo<typeof User>

  /**
   * Formateur ou admin qui a validé l'appel.
   */
  @belongsTo(() => User, { foreignKey: 'rollCallValidatedBy' })
  declare rollCallValidatedByUser: BelongsTo<typeof User>

  /**
   * Formateur ou admin qui a clôturé ; `closedBy` nul sur une séance clôturée = clôture automatique.
   */
  @belongsTo(() => User, { foreignKey: 'closedBy' })
  declare closedByUser: BelongsTo<typeof User>

  @hasOne(() => QrCode)
  declare qrCode: HasOne<typeof QrCode>

  @hasMany(() => Emargement)
  declare emargements: HasMany<typeof Emargement>

  /**
   * La séance est « en cours » de `starts_at - 15 min` à `ends_at`, bornes incluses.
   * Ne regarde que les horaires : c'est SeancePolicy qui refuse une séance clôturée.
   */
  isCurrent(now: DateTime = DateTime.now()) {
    const opensAt = this.startsAt.minus({ minutes: CURRENT_SEANCE_MARGIN_MINUTES })
    return now >= opensAt && now <= this.endsAt
  }
}
