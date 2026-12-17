import { DateTime, Settings } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Seance from '#models/seance'
import type Classroom from '#models/classroom'
import type Emargement from '#models/emargement'
import type User from '#models/user'
import type { SeanceStatus } from '#models/seance'
import type { AttendanceStatus } from '#models/emargement'
import type { EnrollmentStatus } from '#models/enrollment'
import { ClassroomFactory } from '#database/factories/classroom_factory'
import { EmargementFactory } from '#database/factories/emargement_factory'
import { EnrollmentFactory } from '#database/factories/enrollment_factory'
import { SeanceFactory } from '#database/factories/seance_factory'
import { UserFactory } from '#database/factories/user_factory'

/**
 * Outils communs aux tests de l'appel (ESIGN-05), unitaires et fonctionnels.
 * Les horaires sont relatifs à maintenant, avec des marges larges (30 min et plus).
 */

/** Nombre d'inscrits actifs de la classe C1 dans les scénarios de l'énoncé. */
export const ACTIVE_STUDENT_COUNT = 6

const CURRENT_SEANCE_STARTED_MINUTES_AGO = 30
const CURRENT_SEANCE_REMAINING_MINUTES = 60
const SEANCE_DURATION_MINUTES = 90

type SeanceOverrides = {
  startsAt?: DateTime
  endsAt?: DateTime
  status?: SeanceStatus
  rollCallValidatedAt?: DateTime | null
  rollCallValidatedBy?: number | null
  closedAt?: DateTime | null
}

export type RollCallEntry = { studentId: number; status: AttendanceStatus }

/** Horaires d'une séance en cours : commencée il y a 30 min, finit dans 1 h. */
export function currentTimes() {
  const now = DateTime.now()
  return {
    startsAt: now.minus({ minutes: CURRENT_SEANCE_STARTED_MINUTES_AGO }),
    endsAt: now.plus({ minutes: CURRENT_SEANCE_REMAINING_MINUTES }),
  }
}

/** Horaires d'une séance qui commence dans `days` jours (négatif : dans le passé). */
export function timesInDays(days: number) {
  const startsAt = DateTime.now().plus({ days })
  return { startsAt, endsAt: startsAt.plus({ minutes: SEANCE_DURATION_MINUTES }) }
}

export function createTrainer() {
  return UserFactory.apply('trainer').create()
}

export function createAdmin() {
  return UserFactory.apply('admin').create()
}

export function createClassroom() {
  return ClassroomFactory.create()
}

/**
 * Apprenant inscrit dans la classe avec le statut d'inscription donné (ACTIVE par défaut).
 */
export async function createStudent(
  classroom: Classroom,
  attributes: { firstName?: string; lastName?: string } = {},
  enrollmentStatus: EnrollmentStatus = 'ACTIVE'
) {
  const student = await UserFactory.merge(attributes).create()
  await EnrollmentFactory.merge({
    userId: student.id,
    classroomId: classroom.id,
    status: enrollmentStatus,
  }).create()
  return student
}

/** Plusieurs apprenants inscrits (ACTIVE), tous différents. */
export async function createActiveStudents(classroom: Classroom, count = ACTIVE_STUDENT_COUNT) {
  const students: User[] = []
  for (let index = 1; index <= count; index++) {
    students.push(await createStudent(classroom, { lastName: `Nom${index}` }))
  }
  return students
}

/** Séance en cours (voir `currentTimes`) sauf si les surcharges donnent d'autres valeurs. */
export function createSeance(classroom: Classroom, trainer: User, overrides: SeanceOverrides = {}) {
  return SeanceFactory.merge({
    classroomId: classroom.id,
    trainerId: trainer.id,
    ...currentTimes(),
    ...overrides,
  }).create()
}

/** Relit la séance avec sa classe et son formateur, comme le fait le contrôleur. */
export async function loadSeance(seanceId: number) {
  return Seance.query().where('id', seanceId).preload('classroom').preload('trainer').firstOrFail()
}

/** Statut de la séance tel qu'il est en base. */
export async function seanceStatusOf(seanceId: number) {
  const seance = await Seance.findOrFail(seanceId)
  return seance.status
}

/** Date de validation de l'appel telle qu'elle est en base (`null` si non validé). */
export async function validatedAtOf(seanceId: number) {
  const seance = await Seance.findOrFail(seanceId)
  return seance.rollCallValidatedAt
}

/** Un statut d'appel par apprenant (lignes `Emargement`, sans signature). */
export async function markStudents(
  seance: Seance,
  students: User[],
  status: AttendanceStatus
): Promise<Emargement[]> {
  const rows: Emargement[] = []
  for (const student of students) {
    rows.push(
      await EmargementFactory.merge({ seanceId: seance.id, userId: student.id, status }).create()
    )
  }
  return rows
}

/** Marque la séance comme validée directement en base (sans passer par le service testé). */
export async function markRollCallValidated(seance: Seance, validatedBy: User) {
  seance.status = 'OPEN'
  seance.rollCallValidatedAt = DateTime.now()
  seance.rollCallValidatedBy = validatedBy.id
  await seance.save()
}

/** Corps de requête : le même statut pour chaque apprenant. */
export function entriesFor(students: User[], status: AttendanceStatus): RollCallEntry[] {
  return students.map((student) => ({ studentId: student.id, status }))
}

/** Statuts d'appel enregistrés en base : `{ idApprenant: statut }`. */
export async function readStatuses(seanceId: number) {
  const rows = await db.from('emargements').where('seance_id', seanceId)
  return Object.fromEntries(rows.map((row) => [row.user_id, row.status]))
}

export async function countEmargements(seanceId: number) {
  const rows = await db.from('emargements').where('seance_id', seanceId).count('* as total')
  return Number(rows[0].total)
}

/** Nombre de lignes d'un apprenant dans toutes les séances. */
export async function countEmargementsOfStudent(userId: number) {
  const rows = await db.from('emargements').where('user_id', userId).count('* as total')
  return Number(rows[0].total)
}

/** Nombre total de lignes `Emargement`, toutes séances confondues (à comparer avant/après). */
export async function countAllEmargements() {
  const rows = await db.from('emargements').count('* as total')
  return Number(rows[0].total)
}

/** Nombre de corrections tracées pour les lignes d'une séance. */
export async function countCorrections(seanceId: number) {
  const rows = await db
    .from('emargement_corrections')
    .join('emargements', 'emargements.id', 'emargement_corrections.emargement_id')
    .where('emargements.seance_id', seanceId)
    .count('* as total')
  return Number(rows[0].total)
}

/**
 * Vide les tables : pour les tests de concurrence, qui exigent de vrais commits
 * (la transaction globale des autres tests mettrait toutes les requêtes sur une seule connexion).
 */
export async function truncateAllTables() {
  await db.rawQuery(
    'TRUNCATE TABLE emargement_corrections, emargements, qr_codes, seances, enrollments, classrooms, users RESTART IDENTITY CASCADE'
  )
}

/** Durée d'une fenêtre du QR tournant dans l'environnement de test (QR_ROTATION_SECONDS = 30). */
export const QR_WINDOW_MS = 30_000

/** Début de la fenêtre du QR en cours : un multiple de la durée d'une fenêtre (« T0 » de l'énoncé). */
export function alignedWindowStart() {
  return Math.floor(Date.now() / QR_WINDOW_MS) * QR_WINDOW_MS
}

/**
 * Fige l'heure de Luxon (lue aussi par le serveur de test, qui tourne dans le même processus).
 * Renvoie la fonction qui remet l'horloge normale, à appeler dans le `teardown` du test.
 */
export function freezeNowAt(milliseconds: number) {
  Settings.now = () => milliseconds
  return () => {
    Settings.now = () => Date.now()
  }
}

/** Nombre de lignes `qr_codes` (d'une séance, ou de toutes si aucun id n'est donné). */
export async function countQrCodes(seanceId?: number) {
  const query = db.from('qr_codes')
  if (seanceId !== undefined) query.where('seance_id', seanceId)
  const rows = await query.count('* as total')
  return Number(rows[0].total)
}

/** Ligne `qr_codes` d'une séance telle qu'elle est en base (`null` s'il n'y en a pas). */
export async function readQr(seanceId: number) {
  return db.from('qr_codes').where('seance_id', seanceId).first()
}

/** Lance l'action et renvoie l'erreur levée, ou `null` si l'action a réussi. */
export async function captureError(action: () => Promise<unknown>): Promise<any> {
  try {
    await action()
  } catch (error) {
    return error
  }
  return null
}
