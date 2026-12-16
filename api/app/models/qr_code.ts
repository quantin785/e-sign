import { QrCodeSchema } from '#database/schema'
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'
import Seance from '#models/seance'

/**
 * QR d'une séance (un seul par séance). Son `secret` sert à calculer le code
 * tournant affiché au tableau ; il n'est jamais sérialisé.
 */
export default class QrCode extends QrCodeSchema {
  @belongsTo(() => Seance)
  declare seance: BelongsTo<typeof Seance>

  /**
   * Utilisateur qui a affiché le QR (formateur ou admin).
   */
  @belongsTo(() => User, { foreignKey: 'createdBy' })
  declare creator: BelongsTo<typeof User>
}
