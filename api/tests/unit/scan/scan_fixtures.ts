import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import type { HttpContext } from '@adonisjs/core/http'
import HttpExceptionHandler from '#exceptions/handler'
import type Classroom from '#models/classroom'
import type Seance from '#models/seance'
import type User from '#models/user'
import { QrCodeFactory } from '#database/factories/qr_code_factory'
import { UserFactory } from '#database/factories/user_factory'
import QrService from '#services/seance_live/qr_service'
import { createSignTicket } from '#services/scan/sign_ticket'
import {
  alignedWindowStart,
  createAdmin,
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  loadSeance,
  markRollCallValidated,
  markStudents,
} from '../seance_live/roll_call_fixtures.js'

/**
 * Outils communs aux tests du scan et de la signature (ESIGN-07), unitaires et fonctionnels.
 * Les scénarios s'appuient sur les helpers de l'appel (`roll_call_fixtures.ts`).
 */

export const SECOND = 1000
export const MINUTE = 60 * SECOND

/** Data URL PNG valide et courte, utilisée comme signature dans les tests. */
export const SIGNATURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='
export const OTHER_SIGNATURE = 'data:image/png;base64,QUJDREVGR0hJSktMTU5PUA=='

/** Ce que le contrôleur transmet au service : IP et user agent de la requête. */
export const CLIENT = { ip: '203.0.113.7', userAgent: 'Mozilla/5.0 Test' }

/** Messages renvoyés par l'API (contrat du plan, tableau des refus). */
export const QR_INVALID = {
  message: "Ce QR n'est plus valide. Rescannez le QR affiché au tableau.",
}
export const SEANCE_CLOSED_FOR_SCAN = {
  message: "Cette séance est clôturée : la signature n'est plus possible.",
}
export const SIGNATURE_NOT_OPEN = { message: "La signature n'est pas ouverte pour cette séance." }
export const NOT_ENROLLED = {
  message: "Vous n'êtes pas inscrit dans la classe de cette séance. Contactez votre formateur.",
}
export const NOT_MARKED_PRESENT = {
  message:
    "Votre formateur ne vous a pas marqué présent à l'appel. Votre tentative lui a été signalée.",
}
export const SIGN_TICKET_INVALID = {
  message: 'Votre autorisation de signer a expiré. Rescannez le QR.',
}
export const SEANCE_CLOSED_DURING_SIGN = {
  message: "La séance a été clôturée. Votre signature n'a pas été enregistrée.",
}

/** Message « déjà signé » pour une heure de Paris donnée (`HH:MM`). */
export function alreadySigned(time: string) {
  return { message: `Vous avez déjà signé cette séance à ${time}.` }
}

/**
 * Séance en cours d'un nouveau formateur, appel validé (sauf `isValidated = false`),
 * avec son QR créé par `QrService.createOrGet` à l'instant `createdAt`.
 * Chaque séance a son formateur : deux séances du même formateur ne peuvent pas se chevaucher.
 */
export async function createSeanceWithQr(
  classroom: Classroom,
  createdAt: DateTime,
  isValidated = true
) {
  const trainer = await createTrainer()
  const created = await createSeance(classroom, trainer)
  if (isValidated) await markRollCallValidated(created, trainer)
  const seance = await loadSeance(created.id)
  if (isValidated) await new QrService().createOrGet(seance.id, trainer, createdAt)
  return { trainer, seance }
}

/** Insère directement une ligne `qr_codes` (le service du QR la refuserait sans appel validé). */
export async function insertQr(seance: Seance, trainer: User, secret: string) {
  await QrCodeFactory.merge({
    seanceId: seance.id,
    createdBy: trainer.id,
    secret,
    expiresAt: seance.endsAt,
  }).create()
}

/**
 * Scénario de l'énoncé : S1 (classe C1, formateur F1, appel validé, QR créé),
 * A et B de C1 marqués PRESENT, X inscrit seulement dans C2, un admin,
 * et S2 (classe C2, autre formateur, QR créé) pour les codes et tickets d'une autre séance.
 * `t0` est le début de la fenêtre du QR en cours.
 */
export async function createScanScenario() {
  const t0 = alignedWindowStart()
  const createdAt = DateTime.fromMillis(t0)
  const classroom = await createClassroom()
  const otherClassroom = await createClassroom()
  const { trainer, seance } = await createSeanceWithQr(classroom, createdAt)
  const other = await createSeanceWithQr(otherClassroom, createdAt)
  const admin = await createAdmin()
  const studentA = await createStudent(classroom, { firstName: 'Alice' })
  const studentB = await createStudent(classroom, { firstName: 'Bob' })
  const studentX = await createStudent(otherClassroom, { firstName: 'Xavier' })
  await markStudents(seance, [studentA, studentB], 'PRESENT')
  return {
    t0,
    classroom,
    otherClassroom,
    trainer,
    admin,
    seance,
    otherSeance: other.seance,
    studentA,
    studentB,
    studentX,
  }
}

/** Code courant du QR de la séance à l'instant donné (jamais écrit à la main). */
export async function currentCodeOf(seance: Seance, now: DateTime) {
  const display = await new QrService().getCurrentCode(seance, now)
  return display.code
}

/** Code de la fenêtre précédente à l'instant donné. */
export async function previousCodeOf(seance: Seance, now: DateTime) {
  return currentCodeOf(seance, now.minus({ seconds: 30 }))
}

/** Ticket valide pour l'apprenant et la séance, créé à l'instant donné. */
export function ticketFor(student: User, seance: Seance, now: DateTime) {
  return createSignTicket(student.id, seance.id, now)
}

/** Ligne d'émargement d'un apprenant telle qu'elle est en base. */
export async function readRow(seanceId: number, userId: number) {
  return db.from('emargements').where('seance_id', seanceId).where('user_id', userId).first()
}

/** Heure de signature d'une ligne en base (`null` si elle n'est pas signée). */
export async function signedAtOf(seanceId: number, userId: number): Promise<Date | null> {
  const row = await readRow(seanceId, userId)
  return row.signed_at
}

/** Signature (data URL) d'une ligne en base. */
export async function signatureOf(seanceId: number, userId: number): Promise<string | null> {
  const row = await readRow(seanceId, userId)
  return row.signature
}

/** Secret du QR d'une séance, lu en base pour calculer un code à un instant précis. */
export async function secretOf(seanceId: number): Promise<string> {
  const row = await db.from('qr_codes').where('seance_id', seanceId).firstOrFail()
  return row.secret
}

/** Copie des tables que le scan ne doit jamais modifier. */
export async function snapshotTables() {
  return {
    emargements: await db.from('emargements').orderBy('id'),
    qrCodes: await db.from('qr_codes').orderBy('id'),
  }
}

/** Marque une ligne comme déjà signée, directement en base. */
export async function markSigned(
  seanceId: number,
  userId: number,
  signedAt: DateTime,
  signature = SIGNATURE
) {
  await db
    .from('emargements')
    .where('seance_id', seanceId)
    .where('user_id', userId)
    .update({ signed_at: signedAt.toJSDate(), signature, method: 'QR', ip_address: '198.51.100.1' })
}

/** Change le statut d'appel d'une ligne (correction après l'appel). */
export async function setRowStatus(seanceId: number, userId: number, status: string) {
  await db
    .from('emargements')
    .where('seance_id', seanceId)
    .where('user_id', userId)
    .update({ status })
}

/** Change le statut d'une inscription (ex. `LEFT` entre le scan et la signature). */
export async function setEnrollmentStatus(userId: number, classroomId: number, status: string) {
  await db
    .from('enrollments')
    .where('user_id', userId)
    .where('classroom_id', classroomId)
    .update({ status })
}

/** Clôture la séance directement en base. */
export async function closeSeanceInDatabase(seanceId: number, closedAt: DateTime) {
  await db
    .from('seances')
    .where('id', seanceId)
    .update({ status: 'CLOSED', closed_at: closedAt.toJSDate() })
}

/** Apprenant sans aucune inscription. */
export function createStudentWithoutEnrollment() {
  return UserFactory.create()
}

/**
 * Espion de `reportScanRefusal` : remplace `logger.warn` et garde les objets journalisés
 * qui ont un motif (`reason`). À appeler dans `group.each.setup` ; renvoyer `restore` comme nettoyage.
 */
export function spyOnScanRefusals() {
  const calls: unknown[][] = []
  logger.warn = ((...args: unknown[]) => {
    calls.push(args)
  }) as typeof logger.warn

  return {
    /** Objets `{ seanceId, studentId, reason }` signalés depuis le début du test. */
    reported: () =>
      calls
        .map((args) => args[0])
        .filter((first) => typeof first === 'object' && first !== null && 'reason' in first),
    /** Oublie les signalements déjà reçus (pour enchaîner plusieurs cas dans un test). */
    clear: () => {
      calls.length = 0
    },
    /** Tout ce qui a été passé à `logger.warn` (pour chercher une donnée personnelle). */
    rawCalls: () => calls,
    restore: () => {
      delete (logger as unknown as Record<string, unknown>).warn
    },
  }
}

/** Rend une exception comme le fait l'API : statut et corps JSON. */
export async function renderException(error: unknown) {
  const sent: { status?: number; body?: unknown } = {}
  const response = {
    status(status: number) {
      sent.status = status
      return response
    },
    send(body: unknown) {
      sent.body = body
      return response
    },
  }
  const ctx = { response } as unknown as HttpContext
  await new HttpExceptionHandler().handle(error, ctx)
  return sent
}
