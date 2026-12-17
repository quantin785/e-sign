import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type Seance from '#models/seance'
import type User from '#models/user'
import QrCode from '#models/qr_code'
import { rotationSeconds } from '#config/qr'
import { lockSeance } from '#services/seance_live/roll_call_service'
import { SeanceClosedException } from '#services/seance_live/roll_call_errors'
import {
  QrExpiredException,
  QrNotCreatedException,
  RollCallNotValidatedException,
} from '#services/seance_live/qr_errors'

/** Nombre d'octets aléatoires du secret d'un QR. */
const QR_SECRET_BYTES = 32

/** Longueur du code affiché (caractères base64url, donc aussi en octets). */
const QR_CODE_LENGTH = 16

const MILLISECONDS_PER_SECOND = 1000

/**
 * Ce que l'API renvoie pour afficher le QR. Jamais le secret.
 */
export type QrDisplay = {
  seanceId: number
  code: string
  scanPath: string
  rotationSeconds: number
  secondsRemaining: number
  expiresAt: string
}

/**
 * Numéro de la fenêtre de rotation qui contient `now`.
 * Les fenêtres sont calées sur l'heure Unix du serveur : tous les écrans voient le même code.
 */
export function windowIndexAt(now: DateTime): number {
  return Math.floor(now.toMillis() / (rotationSeconds * MILLISECONDS_PER_SECOND))
}

/**
 * Code d'une fenêtre : HMAC-SHA256 du numéro de fenêtre avec le secret du QR,
 * tronqué à 16 caractères base64url.
 */
export function computeCode(secret: string, windowIndex: number): string {
  return createHmac('sha256', secret)
    .update(String(windowIndex))
    .digest('base64url')
    .slice(0, QR_CODE_LENGTH)
}

/**
 * QR tournant d'une séance : création (une seule fois), code courant et vérification d'un code.
 * Les droits (SeancePolicy.act) sont vérifiés avant, par le contrôleur.
 * Le paramètre `now` permet de tester sans attendre la rotation.
 */
export default class QrService {
  /**
   * Crée le QR de la séance s'il n'existe pas encore, puis renvoie le code courant.
   * Idempotent : un second appel renvoie le même QR, sans changer son secret.
   *
   * @param createdBy utilisateur de la session (jamais celui de la requête)
   * @throws SeanceClosedException, RollCallNotValidatedException, QrExpiredException
   */
  async createOrGet(
    seanceId: number,
    createdBy: User,
    now: DateTime = DateTime.now()
  ): Promise<QrDisplay> {
    const qr = await db.transaction(async (trx) => {
      // Le verrou sur la séance fait passer deux créations simultanées l'une après l'autre ;
      // la contrainte UNIQUE(seance_id) reste un filet de sécurité.
      const seance = await lockSeance(seanceId, trx)
      assertQrCanBeShown(seance, now)
      if (seance.rollCallValidatedAt === null) throw new RollCallNotValidatedException()

      const existing = await QrCode.query({ client: trx }).where('seanceId', seanceId).first()
      if (existing) return existing

      return QrCode.create(
        {
          seanceId,
          secret: randomBytes(QR_SECRET_BYTES).toString('base64url'),
          expiresAt: seance.endsAt,
          createdBy: createdBy.id,
        },
        { client: trx }
      )
    })
    return toQrDisplay(qr, now)
  }

  /**
   * Code courant d'un QR déjà affiché. N'écrit rien en base.
   *
   * @throws SeanceClosedException, QrExpiredException, QrNotCreatedException
   */
  async getCurrentCode(seance: Seance, now: DateTime = DateTime.now()): Promise<QrDisplay> {
    assertQrCanBeShown(seance, now)

    const qr = await QrCode.findBy('seanceId', seance.id)
    if (!qr) throw new QrNotCreatedException()
    return toQrDisplay(qr, now)
  }

  /**
   * Indique si `code` est un code valide de la séance (utilisé par le scan, ESIGN-07).
   * Ne lève jamais d'exception : tout refus renvoie `false`.
   * Ne vérifie pas le statut de la séance ni l'appel : c'est le rôle du scan.
   */
  async verifyCode(
    seanceId: number,
    code: string,
    now: DateTime = DateTime.now()
  ): Promise<boolean> {
    const qr = await QrCode.findBy('seanceId', seanceId)
    if (!qr) return false
    if (isAfter(now, qr.expiresAt)) return false

    // timingSafeEqual exige deux tampons de même taille : la longueur ne révèle rien du code.
    const received = Buffer.from(code)
    if (received.length !== QR_CODE_LENGTH) return false

    // On accepte aussi le code précédent : l'apprenant a pu scanner juste avant la rotation.
    // Les deux comparaisons sont toujours faites, pour garder un temps de réponse constant.
    const currentWindow = windowIndexAt(now)
    const matchesCurrent = isSameCode(received, computeCode(qr.secret, currentWindow))
    const matchesPrevious = isSameCode(received, computeCode(qr.secret, currentWindow - 1))
    return matchesCurrent || matchesPrevious
  }
}

/**
 * Refus communs à la création et à la lecture : séance clôturée, puis séance terminée.
 * On teste « clôturée » en premier, comme pour l'appel.
 */
function assertQrCanBeShown(seance: Seance, now: DateTime) {
  if (seance.status === 'CLOSED') throw new SeanceClosedException()
  if (isAfter(now, seance.endsAt)) throw new QrExpiredException()
}

/** Vrai si `now` est strictement après `limit`. */
export function isAfter(now: DateTime, limit: DateTime) {
  return now.toMillis() > limit.toMillis()
}

/** Comparaison à temps constant de deux codes de même longueur. */
function isSameCode(received: Buffer, expected: string) {
  return timingSafeEqual(received, Buffer.from(expected))
}

/**
 * Secondes avant le prochain code, entre 1 et `rotationSeconds`.
 * Calculées par le serveur : l'horloge du PC qui affiche le QR n'entre pas en compte.
 */
function secondsRemainingAt(now: DateTime) {
  const windowStart = windowIndexAt(now) * rotationSeconds * MILLISECONDS_PER_SECOND
  const elapsedSeconds = Math.floor((now.toMillis() - windowStart) / MILLISECONDS_PER_SECOND)
  return rotationSeconds - elapsedSeconds
}

/** Réponse de l'API pour un QR : code courant et minuterie, sans le secret. */
function toQrDisplay(qr: QrCode, now: DateTime): QrDisplay {
  const code = computeCode(qr.secret, windowIndexAt(now))
  const query = new URLSearchParams({ seance: String(qr.seanceId), code })
  return {
    seanceId: qr.seanceId,
    code,
    scanPath: `/scan?${query}`,
    rotationSeconds,
    secondsRemaining: secondsRemainingAt(now),
    expiresAt: qr.expiresAt.toISO()!,
  }
}
