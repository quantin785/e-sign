import { DateTime } from 'luxon'
import logger from '@adonisjs/core/services/logger'
import type User from '#models/user'
import { publishScanRefusal } from '#services/seance_live/seance_live_channel'

/**
 * Motifs des refus signalés au formateur (vérifications 3 à 5 du scan).
 */
export const SCAN_REFUSAL_REASONS = {
  SEANCE_CLOSED: 'SEANCE_CLOSED',
  SIGNATURE_NOT_OPEN: 'SIGNATURE_NOT_OPEN',
  NOT_ENROLLED: 'NOT_ENROLLED',
  NOT_MARKED_PRESENT: 'NOT_MARKED_PRESENT',
} as const

export type ScanRefusalReason = (typeof SCAN_REFUSAL_REASONS)[keyof typeof SCAN_REFUSAL_REASONS]

/**
 * Signale au formateur un scan refusé après un QR valide (l'apprenant était dans la salle) :
 * une ligne de journal et un événement en direct. Rien n'est stocké en base (décision du 16/12).
 * On ne journalise que des identifiants et le motif : aucune donnée personnelle.
 */
export function reportScanRefusal(
  seanceId: number,
  student: User,
  reason: ScanRefusalReason,
  now: DateTime = DateTime.now()
) {
  logger.warn({ seanceId, studentId: student.id, reason }, 'Scan refusé')
  publishScanRefusal(seanceId, student.id, reason, now)
}
