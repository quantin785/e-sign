import { EmargementSchema } from '#database/schema'
import { belongsTo, hasMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import User from '#models/user'
import Seance from '#models/seance'
import EmargementCorrection from '#models/emargement_correction'

/**
 * Statut d'appel (`status`) et statut final après clôture (`final_status`).
 */
export const ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'] as const
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]

/**
 * QR : signé par l'apprenant ; MANUAL : présence saisie par le formateur, avec un motif.
 */
export const SIGNATURE_METHODS = ['QR', 'MANUAL'] as const
export type SignatureMethod = (typeof SIGNATURE_METHODS)[number]

/**
 * Émargement tel que l'API le renvoie (contrat de plan.md, section 4).
 */
export type ApiEmargement = {
  id: number
  student: { id: number; firstName: string; lastName: string }
  status: AttendanceStatus
  finalStatus: AttendanceStatus | null
  signedAt: string | null
  method: SignatureMethod | null
  manualReason: string | null
}

/**
 * Ligne de présence d'un apprenant pour une séance : créée par l'appel,
 * complétée par la signature, figée par la clôture.
 */
export default class Emargement extends EmargementSchema {
  @belongsTo(() => Seance)
  declare seance: BelongsTo<typeof Seance>

  @belongsTo(() => User, { foreignKey: 'userId' })
  declare student: BelongsTo<typeof User>

  /**
   * Formateur ou admin qui a saisi une présence manuelle.
   */
  @belongsTo(() => User, { foreignKey: 'enteredBy' })
  declare enteredByUser: BelongsTo<typeof User>

  @hasMany(() => EmargementCorrection)
  declare corrections: HasMany<typeof EmargementCorrection>

  /**
   * Données renvoyées par l'API. Jamais le tracé de signature, l'IP ni le user agent
   * (données personnelles). La relation `student` doit être préchargée (`preload('student')`).
   */
  toApiJson(): ApiEmargement {
    return {
      id: this.id,
      student: {
        id: this.student.id,
        firstName: this.student.firstName,
        lastName: this.student.lastName,
      },
      status: this.status,
      finalStatus: this.finalStatus,
      signedAt: this.signedAt?.toISO() ?? null,
      method: this.method,
      manualReason: this.manualReason,
    }
  }
}
