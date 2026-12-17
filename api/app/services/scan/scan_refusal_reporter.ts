import logger from '@adonisjs/core/services/logger'
import type User from '#models/user'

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
 * Signale au formateur un scan refusé après un QR valide (l'apprenant était dans la salle).
 * Aujourd'hui une ligne de journal ; ESIGN-08 y ajoutera la diffusion en direct.
 * On ne journalise que des identifiants et le motif : aucune donnée personnelle.
 */
export function reportScanRefusal(seanceId: number, student: User, reason: ScanRefusalReason) {
  logger.warn({ seanceId, studentId: student.id, reason }, 'Scan refusé')
}
