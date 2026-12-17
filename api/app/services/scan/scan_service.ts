import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Emargement, { type AttendanceStatus } from '#models/emargement'
import type Seance from '#models/seance'
import type User from '#models/user'
import QrService, { isAfter } from '#services/seance_live/qr_service'
import {
  activeEnrollments,
  findSeanceWithRelations,
  lockSeance,
} from '#services/seance_live/roll_call_service'
import {
  AlreadySignedException,
  NotEnrolledException,
  NotMarkedPresentException,
  QrInvalidException,
  ScanSeanceClosedException,
  SeanceClosedDuringSignException,
  SignTicketInvalidException,
  SignatureNotOpenException,
} from '#services/scan/scan_errors'
import {
  SCAN_REFUSAL_REASONS,
  reportScanRefusal,
  type ScanRefusalReason,
} from '#services/scan/scan_refusal_reporter'
import { publishSignature } from '#services/seance_live/seance_live_channel'
import { createSignTicket, isSignTicketValidFor, type SignTicket } from '#services/scan/sign_ticket'

/** Longueur de la colonne `emargements.user_agent`. */
export const USER_AGENT_MAX_LENGTH = 255

/** Statuts d'appel qui autorisent la signature. */
const SIGNABLE_STATUSES: AttendanceStatus[] = ['PRESENT', 'LATE']

/** Ce que le contrôleur transmet de la requête : IP et user agent du téléphone. */
export type SignClient = { ip: string; userAgent?: string }

export type ScanResult = { ticket: SignTicket; seance: Seance }

export type SignResult = { seance: Seance; emargement: Emargement }

/**
 * Scan du QR et signature de l'apprenant (parcours principal, étape 5).
 * L'apprenant vient toujours de la session ; `now` est un paramètre pour les tests.
 */
export default class ScanService {
  /**
   * Applique les vérifications 2 à 6 dans l'ordre et renvoie un ticket de signature.
   * N'écrit rien en base. Les refus 3 à 5 sont signalés au formateur.
   *
   * @throws QrInvalidException, ScanSeanceClosedException, SignatureNotOpenException,
   *         NotEnrolledException, NotMarkedPresentException, AlreadySignedException
   */
  async scan(
    student: User,
    seanceId: number,
    code: string,
    now: DateTime = DateTime.now()
  ): Promise<ScanResult> {
    const isCodeValid = await new QrService().verifyCode(seanceId, code, now)
    if (!isCodeValid) throw new QrInvalidException()

    const seance = await findSeanceWithRelations(seanceId)
    try {
      await assertCanSign(seance, student.id, now)
    } catch (error) {
      reportIfNeeded(seance, student, error, now)
      throw error
    }
    return { ticket: createSignTicket(student.id, seance.id, now), seance }
  }

  /**
   * Enregistre la signature de l'apprenant sur sa ligne d'émargement, à l'heure du serveur.
   * Le ticket du scan doit être valide ; les vérifications 3 à 6 sont refaites sous verrou.
   * Ne touche ni `status` ni `final_status`.
   *
   * @param ticket valeur lue dans la session (non vérifiée)
   * @throws SignTicketInvalidException, SeanceClosedDuringSignException, et les refus 3b à 6
   */
  async sign(
    student: User,
    seanceId: number,
    ticket: unknown,
    signature: string,
    client: SignClient,
    now: DateTime = DateTime.now()
  ): Promise<SignResult> {
    if (!isSignTicketValidFor(ticket, student.id, seanceId, now)) {
      throw new SignTicketInvalidException()
    }

    const emargementId = await db.transaction(async (trx) => {
      // Le verrou sur la séance fait passer une signature et une clôture l'une après l'autre,
      // et deux signatures simultanées (double clic) aussi : la seconde voit « déjà signé ».
      const seance = await lockSeance(seanceId, trx)
      if (seance.status === 'CLOSED') throw new SeanceClosedDuringSignException()

      const emargement = await assertCanSign(seance, student.id, now, trx)
      emargement.merge({
        signedAt: now,
        signature,
        method: 'QR',
        ipAddress: client.ip,
        userAgent: client.userAgent?.slice(0, USER_AGENT_MAX_LENGTH) ?? null,
      })
      await emargement.save()
      return emargement.id
    })

    const emargement = await Emargement.query()
      .where('id', emargementId)
      .preload('student')
      .firstOrFail()

    // Après le commit : un abonné ne doit jamais voir une signature qui serait annulée.
    publishSignature(emargement)
    return { seance: await findSeanceWithRelations(seanceId), emargement }
  }
}

/**
 * Vérifications 3 à 6, dans l'ordre : séance ouverte et appel validé, inscription active,
 * marqué Présent ou Retard, pas encore signé. Renvoie la ligne d'émargement de l'apprenant
 * (verrouillée si on est dans une transaction).
 */
async function assertCanSign(
  seance: Seance,
  studentId: number,
  now: DateTime,
  trx?: TransactionClientContract
): Promise<Emargement> {
  if (seance.status === 'CLOSED') throw new ScanSeanceClosedException()
  // Séance ouverte (pas seulement planifiée), appel validé et horaire non dépassé.
  const isOpen = seance.status === 'OPEN' && seance.rollCallValidatedAt !== null
  if (!isOpen || isAfter(now, seance.endsAt)) throw new SignatureNotOpenException()

  const enrollment = await activeEnrollments(seance, trx).where('userId', studentId).first()
  if (!enrollment) throw new NotEnrolledException()

  const emargement = await findEmargement(seance.id, studentId, trx)
  if (!emargement || !SIGNABLE_STATUSES.includes(emargement.status)) {
    throw new NotMarkedPresentException()
  }
  if (emargement.signedAt !== null) throw new AlreadySignedException(emargement.signedAt)
  return emargement
}

/** Ligne d'émargement de l'apprenant ; dans une transaction, elle est verrouillée pour l'écriture. */
function findEmargement(seanceId: number, studentId: number, trx?: TransactionClientContract) {
  const query = Emargement.query(trx ? { client: trx } : undefined)
    .where('seanceId', seanceId)
    .where('userId', studentId)
  if (trx) query.forUpdate()
  return query.first()
}

/**
 * Signale au formateur les refus 3 à 5 : l'apprenant avait un QR valide, il était donc dans la salle.
 * « Déjà signé » (6) n'est pas signalé : ce n'est pas une anomalie.
 */
function reportIfNeeded(seance: Seance, student: User, error: unknown, now: DateTime) {
  const reason = refusalReasonOf(error)
  if (reason) reportScanRefusal(seance.id, student, reason, now)
}

function refusalReasonOf(error: unknown): ScanRefusalReason | null {
  if (error instanceof ScanSeanceClosedException) return SCAN_REFUSAL_REASONS.SEANCE_CLOSED
  if (error instanceof SignatureNotOpenException) return SCAN_REFUSAL_REASONS.SIGNATURE_NOT_OPEN
  if (error instanceof NotEnrolledException) return SCAN_REFUSAL_REASONS.NOT_ENROLLED
  if (error instanceof NotMarkedPresentException) return SCAN_REFUSAL_REASONS.NOT_MARKED_PRESENT
  return null
}
