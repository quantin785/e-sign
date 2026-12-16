import { EmargementCorrectionSchema } from '#database/schema'
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'
import Emargement from '#models/emargement'

/**
 * Champ corrigé : `status` (zone A, pendant la séance) ou `final_status` (zone B, après clôture).
 */
export const CORRECTION_FIELDS = ['status', 'final_status'] as const
export type CorrectionField = (typeof CORRECTION_FIELDS)[number]

/**
 * Trace d'une correction d'émargement (décision D1) : qui, quand, avant, après, motif.
 * Jamais modifiée ni supprimée.
 */
export default class EmargementCorrection extends EmargementCorrectionSchema {
  @belongsTo(() => Emargement)
  declare emargement: BelongsTo<typeof Emargement>

  @belongsTo(() => User, { foreignKey: 'changedBy' })
  declare changedByUser: BelongsTo<typeof User>
}
