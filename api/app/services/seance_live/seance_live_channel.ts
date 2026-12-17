import type { DateTime } from 'luxon'
import logger from '@adonisjs/core/services/logger'
import transmit from '@adonisjs/transmit/services/main'
import type Emargement from '#models/emargement'
import type { SignatureMethod } from '#models/emargement'
import Seance from '#models/seance'
import type User from '#models/user'
import SeancePolicy from '#policies/seance_policy'
import type { ScanRefusalReason } from '#services/scan/scan_refusal_reporter'

/**
 * Événements diffusés au formateur pendant la séance.
 * Liste blanche volontairement minimale : ni nom, ni image de signature, ni IP, ni user agent.
 * Le front a déjà les noms grâce à l'état complet (GET /live).
 */
export type SeanceLiveEvent =
  | { type: 'SIGNED'; studentId: number; signedAt: string; method: SignatureMethod }
  | { type: 'SCAN_REFUSED'; studentId: number; reason: ScanRefusalReason; refusedAt: string }

/** Un identifiant de canal valide est un entier positif écrit en chiffres, rien d'autre. */
const SEANCE_ID_PATTERN = /^[1-9]\d*$/

/**
 * Nom du canal d'une séance. C'est le SEUL canal sur lequel on publie : un canal sans règle
 * `authorize` est public pour tout utilisateur connecté.
 */
export function seanceChannel(seanceId: number) {
  return `seances/${seanceId}`
}

/**
 * Dit si l'utilisateur a le droit de s'abonner au canal d'une séance :
 * même règle que la lecture de la séance (formateur de la séance ou admin).
 *
 * @param idParam identifiant lu dans le nom du canal (texte, donc à valider)
 */
export async function canFollowSeance(user: User | undefined, idParam: string) {
  if (!user || !SEANCE_ID_PATTERN.test(idParam)) return false

  const seance = await Seance.find(Number(idParam))
  if (!seance) return false
  return new SeancePolicy().view(user, seance)
}

/**
 * Diffuse une signature enregistrée. À appeler APRÈS le commit de la transaction.
 * La relation `seance` n'est pas nécessaire : on utilise `seanceId`.
 */
export function publishSignature(emargement: Emargement) {
  publish(emargement.seanceId, {
    type: 'SIGNED',
    studentId: emargement.userId,
    signedAt: emargement.signedAt!.toUTC().toISO()!,
    method: emargement.method!,
  })
}

/** Diffuse un scan refusé (l'apprenant avait un QR valide, il est donc dans la salle). */
export function publishScanRefusal(
  seanceId: number,
  studentId: number,
  reason: ScanRefusalReason,
  refusedAt: DateTime
) {
  publish(seanceId, {
    type: 'SCAN_REFUSED',
    studentId,
    reason,
    refusedAt: refusedAt.toUTC().toISO()!,
  })
}

/**
 * Une panne de diffusion ne doit jamais faire échouer une signature déjà enregistrée :
 * on journalise l'erreur (sans donnée personnelle) et on continue.
 */
function publish(seanceId: number, event: SeanceLiveEvent) {
  try {
    transmit.broadcast(seanceChannel(seanceId), event)
  } catch (error) {
    logger.error({ err: error, seanceId, eventType: event.type }, 'Diffusion en direct impossible')
  }
}
