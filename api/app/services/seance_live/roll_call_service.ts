import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Seance from '#models/seance'
import Enrollment from '#models/enrollment'
import Emargement from '#models/emargement'
import type { AttendanceStatus } from '#models/emargement'
import type User from '#models/user'
import {
  IncompleteRollCallException,
  RollCallAlreadyValidatedException,
  SeanceClosedException,
  StudentNotEnrolledException,
} from '#services/seance_live/roll_call_errors'

export type RollCallEntry = { studentId: number; status: AttendanceStatus }

export type RollCallStudent = {
  id: number
  firstName: string
  lastName: string
  status: AttendanceStatus | null
}

export type RollCall = {
  seance: Seance
  students: RollCallStudent[]
  isEditable: boolean
}

/**
 * Appel d'une séance : lecture, enregistrement des statuts et validation.
 * Les droits (formateur de la séance, séance en cours) sont vérifiés avant, par SeancePolicy.
 */
export default class RollCallService {
  /**
   * Inscrits actifs de la classe avec leur statut (null s'ils n'en ont pas encore).
   * La relation `classroom` et `trainer` de la séance doivent être préchargées.
   *
   * @param canAct résultat de SeancePolicy.act pour l'utilisateur connecté
   */
  async getRollCall(seance: Seance, canAct: boolean): Promise<RollCall> {
    const enrollments = await activeEnrollments(seance).preload('user')
    const emargements = await Emargement.query().where('seanceId', seance.id)
    const statusByStudentId = new Map(emargements.map((row) => [row.userId, row.status]))

    const students = enrollments
      .map(({ user }) => ({
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        status: statusByStudentId.get(user.id) ?? null,
      }))
      .sort(compareByName)

    const isEditable = canAct && seance.status !== 'CLOSED' && seance.rollCallValidatedAt === null
    return { seance, students, isEditable }
  }

  /**
   * Enregistre (crée ou met à jour) les statuts reçus, même partiels : c'est un brouillon.
   * Le premier enregistrement ouvre la séance (PLANNED → OPEN). Tout ou rien.
   *
   * @throws SeanceClosedException, RollCallAlreadyValidatedException, StudentNotEnrolledException
   */
  async saveStatuses(seanceId: number, entries: RollCallEntry[]): Promise<RollCall> {
    await db.transaction(async (trx) => {
      const seance = await lockSeance(seanceId, trx)
      assertRollCallCanChange(seance)
      await assertAllEnrolled(seance, entries, trx)

      await Emargement.updateOrCreateMany(
        ['seanceId', 'userId'],
        entries.map((entry) => ({
          seanceId,
          userId: entry.studentId,
          status: entry.status,
        })),
        { client: trx }
      )
      openSeance(seance)
      await seance.save()
    })
    return this.#reload(seanceId)
  }

  /**
   * Valide l'appel, une seule fois : chaque inscrit actif doit avoir un statut.
   * L'auteur (`validatedBy`) est l'utilisateur de la session, jamais celui de la requête.
   *
   * @throws SeanceClosedException, RollCallAlreadyValidatedException, IncompleteRollCallException
   */
  async validate(seanceId: number, validatedBy: User): Promise<RollCall> {
    await db.transaction(async (trx) => {
      const seance = await lockSeance(seanceId, trx)
      assertRollCallCanChange(seance)

      const missingCount = await countStudentsWithoutStatus(seance, trx)
      if (missingCount > 0) throw new IncompleteRollCallException(missingCount)

      seance.rollCallValidatedAt = DateTime.now()
      seance.rollCallValidatedBy = validatedBy.id
      openSeance(seance)
      await seance.save()
    })
    return this.#reload(seanceId)
  }

  /**
   * Relit la séance (avec classe et formateur) après une écriture.
   * L'appelant est déjà autorisé à agir : `canAct` vaut vrai.
   */
  async #reload(seanceId: number): Promise<RollCall> {
    const seance = await findSeanceWithRelations(seanceId)
    return this.getRollCall(seance, true)
  }
}

/**
 * Séance avec sa classe et son formateur (404 si elle n'existe pas).
 * Utilisée par le contrôleur (droits) et par le service (relecture après écriture).
 */
export function findSeanceWithRelations(seanceId: number) {
  return Seance.query().where('id', seanceId).preload('classroom').preload('trainer').firstOrFail()
}

/** Requête des inscriptions ACTIVE de la classe de la séance (dans la transaction si fournie). */
export function activeEnrollments(seance: Seance, trx?: TransactionClientContract) {
  return Enrollment.query(trx ? { client: trx } : undefined)
    .where('classroomId', seance.classroomId)
    .where('status', 'ACTIVE')
}

/** Tri par nom puis prénom, en tenant compte des accents (aussi utilisé par le suivi en direct). */
export function compareByName(
  first: { firstName: string; lastName: string },
  second: { firstName: string; lastName: string }
) {
  return (
    first.lastName.localeCompare(second.lastName, 'fr') ||
    first.firstName.localeCompare(second.firstName, 'fr')
  )
}

/**
 * Relit la séance en verrouillant sa ligne jusqu'à la fin de la transaction :
 * deux requêtes simultanées passent l'une après l'autre.
 */
export function lockSeance(seanceId: number, trx: TransactionClientContract) {
  return Seance.query({ client: trx }).where('id', seanceId).forUpdate().firstOrFail()
}

/**
 * On teste « clôturée » avant « déjà validée » : une séance clôturée est toujours refusée,
 * même à l'admin (ses corrections après clôture portent sur final_status, pas sur l'appel).
 */
function assertRollCallCanChange(seance: Seance) {
  if (seance.status === 'CLOSED') throw new SeanceClosedException()
  if (seance.rollCallValidatedAt !== null) throw new RollCallAlreadyValidatedException()
}

/** Chaque apprenant de la requête doit avoir une inscription ACTIVE dans la classe de la séance. */
async function assertAllEnrolled(
  seance: Seance,
  entries: RollCallEntry[],
  trx: TransactionClientContract
) {
  const studentIds = entries.map((entry) => entry.studentId)
  const enrollments = await activeEnrollments(seance, trx).whereIn('userId', studentIds)
  if (enrollments.length !== new Set(studentIds).size) throw new StudentNotEnrolledException()
}

/** Nombre d'inscrits actifs qui n'ont pas de ligne d'émargement pour cette séance. */
async function countStudentsWithoutStatus(seance: Seance, trx: TransactionClientContract) {
  const enrollments = await activeEnrollments(seance, trx)
  const rows = await Emargement.query({ client: trx }).where('seanceId', seance.id)
  const studentIdsWithStatus = new Set(rows.map((row) => row.userId))
  return enrollments.filter((enrollment) => !studentIdsWithStatus.has(enrollment.userId)).length
}

/** Passe la séance PLANNED → OPEN en mémoire (premier enregistrement de l'appel) ; l'appelant sauvegarde. */
function openSeance(seance: Seance) {
  if (seance.status === 'PLANNED') seance.status = 'OPEN'
}
