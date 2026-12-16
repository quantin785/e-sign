import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import Emargement from '#models/emargement'
import { UserFactory } from '#database/factories/user_factory'
import { ClassroomFactory } from '#database/factories/classroom_factory'
import { EnrollmentFactory } from '#database/factories/enrollment_factory'
import { SeanceFactory } from '#database/factories/seance_factory'
import { QrCodeFactory } from '#database/factories/qr_code_factory'
import { EmargementFactory } from '#database/factories/emargement_factory'
import { EmargementCorrectionFactory } from '#database/factories/emargement_correction_factory'
import {
  PG_ERRORS,
  at,
  databaseErrorCode,
  userRow,
  enrollmentRow,
  seanceRow,
  qrCodeRow,
  emargementRow,
  correctionRow,
} from './schema_helpers.js'

/**
 * Un formateur, une classe et sa séance de 09:00 à 11:00 (17/12/2026, UTC).
 */
async function createTrainerSeance() {
  const trainer = await UserFactory.apply('trainer').create()
  const classroom = await ClassroomFactory.create()
  const seance = await SeanceFactory.merge({
    trainerId: trainer.id,
    classroomId: classroom.id,
    startsAt: at('09:00'),
    endsAt: at('11:00'),
  }).create()
  return { trainer, classroom, seance }
}

/**
 * Séance de 09:00 à 11:00 avec un apprenant marqué présent (émargement enregistré).
 */
async function createSeanceWithEmargement() {
  const { trainer, classroom, seance } = await createTrainerSeance()
  const student = await UserFactory.create()
  const emargement = await EmargementFactory.merge({
    seanceId: seance.id,
    userId: student.id,
  }).create()
  return { trainer, classroom, seance, student, emargement }
}

test.group('Contraintes du schéma', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('U17 — Unicité : users.email unique', async ({ assert }) => {
    await UserFactory.merge({ email: 'dup@esign.test' }).create()

    const code = await databaseErrorCode((trx) =>
      trx.table('users').insert(userRow({ email: 'dup@esign.test' }))
    )

    assert.equal(code, PG_ERRORS.uniqueViolation)
  })

  test('U18 — Unicité des inscriptions : UNIQUE(user_id, classroom_id) sur enrollments', async ({
    assert,
  }) => {
    const student = await UserFactory.create()
    const classroom = await ClassroomFactory.create()
    const otherClassroom = await ClassroomFactory.create()
    await EnrollmentFactory.merge({ userId: student.id, classroomId: classroom.id }).create()

    const code = await databaseErrorCode((trx) =>
      trx
        .table('enrollments')
        .insert(enrollmentRow({ user_id: student.id, classroom_id: classroom.id, status: 'LEFT' }))
    )
    const otherEnrollment = await EnrollmentFactory.merge({
      userId: student.id,
      classroomId: otherClassroom.id,
    }).create()

    assert.equal(code, PG_ERRORS.uniqueViolation)
    assert.exists(otherEnrollment.id)
  })

  test('U19 — R5 apprenant (une seule signature) : UNIQUE(seance_id, user_id) sur emargements', async ({
    assert,
  }) => {
    const { seance, student } = await createSeanceWithEmargement()

    const code = await databaseErrorCode((trx) =>
      trx.table('emargements').insert(emargementRow({ seance_id: seance.id, user_id: student.id }))
    )

    // Filet contre la double signature ou le double appel en concurrence.
    assert.equal(code, PG_ERRORS.uniqueViolation)
  })

  test('U20 — R3 formateur (un seul QR) : un seul QR par séance (UNIQUE(seance_id) sur qr_codes)', async ({
    assert,
  }) => {
    const { trainer, seance } = await createTrainerSeance()
    await QrCodeFactory.merge({ seanceId: seance.id, createdBy: trainer.id }).create()

    const code = await databaseErrorCode((trx) =>
      trx.table('qr_codes').insert(qrCodeRow({ seance_id: seance.id, created_by: trainer.id }))
    )

    assert.equal(code, PG_ERRORS.uniqueViolation)
  })

  test('U21 — Schéma des séances : CHECK (ends_at > starts_at) sur seances', async ({ assert }) => {
    const trainer = await UserFactory.apply('trainer').create()
    const classroom = await ClassroomFactory.create()
    const ids = { trainer_id: trainer.id, classroom_id: classroom.id }

    const sameTimeCode = await databaseErrorCode((trx) =>
      trx
        .table('seances')
        .insert(
          seanceRow({ ...ids, starts_at: at('09:00').toJSDate(), ends_at: at('09:00').toJSDate() })
        )
    )
    const endsBeforeCode = await databaseErrorCode((trx) =>
      trx
        .table('seances')
        .insert(
          seanceRow({ ...ids, starts_at: at('09:00').toJSDate(), ends_at: at('08:00').toJSDate() })
        )
    )

    assert.equal(sameTimeCode, PG_ERRORS.checkViolation)
    assert.equal(endsBeforeCode, PG_ERRORS.checkViolation)
  })

  test('U22 — Schéma des classes : CHECK (end_date >= start_date) sur classrooms', async ({
    assert,
  }) => {
    const startDate = DateTime.fromISO('2026-09-01')

    const code = await databaseErrorCode((trx) =>
      ClassroomFactory.client(trx)
        .merge({ startDate, endDate: startDate.minus({ days: 1 }) })
        .create()
    )
    const oneDayClassroom = await ClassroomFactory.merge({ startDate, endDate: startDate }).create()

    assert.equal(code, PG_ERRORS.checkViolation)
    assert.exists(oneDayClassroom.id)
  })

  test('U23 — Pas de chevauchement des séances d’un formateur : un formateur ne peut pas avoir deux séances qui se chevauchent', async ({
    assert,
  }) => {
    const { trainer, classroom } = await createTrainerSeance()
    const otherClassroom = await ClassroomFactory.create()

    /**
     * Tente d'ajouter une séance du même formateur et renvoie le code d'erreur.
     */
    function addTrainerSeance(classroomId: number, startTime: string, endTime: string) {
      return databaseErrorCode((trx) =>
        trx.table('seances').insert(
          seanceRow({
            trainer_id: trainer.id,
            classroom_id: classroomId,
            starts_at: at(startTime).toJSDate(),
            ends_at: at(endTime).toJSDate(),
          })
        )
      )
    }

    const codes = [
      await addTrainerSeance(classroom.id, '10:00', '12:00'),
      await addTrainerSeance(classroom.id, '09:30', '10:30'),
      await addTrainerSeance(classroom.id, '08:00', '12:00'),
      await addTrainerSeance(otherClassroom.id, '10:00', '12:00'),
    ]

    // La contrainte porte sur le formateur, pas sur la classe.
    assert.deepEqual(codes, [
      PG_ERRORS.exclusionViolation,
      PG_ERRORS.exclusionViolation,
      PG_ERRORS.exclusionViolation,
      PG_ERRORS.exclusionViolation,
    ])
  })

  test('U24 — Pas de chevauchement des séances d’un formateur : deux formateurs différents peuvent avoir des séances simultanées', async ({
    assert,
  }) => {
    const { classroom } = await createTrainerSeance()
    const otherTrainer = await UserFactory.apply('trainer').create()

    const simultaneousSeance = await SeanceFactory.merge({
      trainerId: otherTrainer.id,
      classroomId: classroom.id,
      startsAt: at('09:00'),
      endsAt: at('11:00'),
    }).create()

    assert.exists(simultaneousSeance.id)
  })

  test('U25 — Pas de chevauchement des séances d’un formateur : deux séances contiguës du même formateur sont acceptées', async ({
    assert,
  }) => {
    const { trainer, classroom } = await createTrainerSeance()
    const ids = { trainerId: trainer.id, classroomId: classroom.id }

    const seanceAfter = await SeanceFactory.merge({
      ...ids,
      startsAt: at('11:00'),
      endsAt: at('13:00'),
    }).create()
    const seanceBefore = await SeanceFactory.merge({
      ...ids,
      startsAt: at('07:00'),
      endsAt: at('09:00'),
    }).create()

    // Intervalle semi-ouvert [début, fin) : se toucher n'est pas se chevaucher.
    assert.exists(seanceAfter.id)
    assert.exists(seanceBefore.id)
  })

  test('U26 — Schéma, énumérations : toute valeur hors énumération est refusée', async ({
    assert,
  }) => {
    const { trainer, classroom, seance, emargement } = await createSeanceWithEmargement()
    const student = await UserFactory.create()
    const otherStudent = await UserFactory.create()
    const seanceIds = { seance_id: seance.id, user_id: student.id }
    const correctionIds = { emargement_id: emargement.id, changed_by: trainer.id }

    const codes = [
      await databaseErrorCode((trx) => trx.table('users').insert(userRow({ role: 'SUPERADMIN' }))),
      await databaseErrorCode((trx) =>
        trx
          .table('enrollments')
          .insert(
            enrollmentRow({ user_id: student.id, classroom_id: classroom.id, status: 'PAUSED' })
          )
      ),
      await databaseErrorCode((trx) =>
        trx.table('seances').insert(
          seanceRow({
            trainer_id: trainer.id,
            classroom_id: classroom.id,
            starts_at: at('14:00').toJSDate(),
            ends_at: at('16:00').toJSDate(),
            status: 'DRAFT',
          })
        )
      ),
      await databaseErrorCode((trx) =>
        trx.table('emargements').insert(emargementRow({ ...seanceIds, status: 'present' }))
      ),
      await databaseErrorCode((trx) =>
        trx.table('emargements').insert(emargementRow({ ...seanceIds, final_status: 'UNKNOWN' }))
      ),
      await databaseErrorCode((trx) =>
        trx.table('emargements').insert(emargementRow({ ...seanceIds, method: 'NFC' }))
      ),
      await databaseErrorCode((trx) =>
        trx
          .table('emargement_corrections')
          .insert(correctionRow({ ...correctionIds, field: 'signed_at' }))
      ),
      await databaseErrorCode((trx) =>
        trx
          .table('emargement_corrections')
          .insert(correctionRow({ ...correctionIds, new_value: 'MAYBE' }))
      ),
    ]
    const emargementWithoutFinalStatus = await EmargementFactory.merge({
      seanceId: seance.id,
      userId: otherStudent.id,
      finalStatus: null,
      method: null,
    }).create()

    assert.deepEqual(codes, Array(8).fill(PG_ERRORS.checkViolation))
    assert.exists(emargementWithoutFinalStatus.id)
  })

  test('U27 — R5 et R9 formateur (motif et traçabilité) : les champs obligatoires de traçabilité ne peuvent pas être vides', async ({
    assert,
  }) => {
    const { trainer, seance, emargement } = await createSeanceWithEmargement()
    const otherStudent = await UserFactory.create()
    const correctionIds = { emargement_id: emargement.id, changed_by: trainer.id }

    const codes = [
      await databaseErrorCode((trx) =>
        trx
          .table('emargement_corrections')
          .insert(correctionRow({ ...correctionIds, reason: null }))
      ),
      await databaseErrorCode((trx) =>
        trx
          .table('emargement_corrections')
          .insert(correctionRow({ ...correctionIds, new_value: null }))
      ),
      await databaseErrorCode((trx) =>
        trx
          .table('emargements')
          .insert(emargementRow({ seance_id: seance.id, user_id: otherStudent.id, status: null }))
      ),
    ]
    // old_value peut être vide : final_status n'existe pas encore avant la clôture.
    const correctionWithoutOldValue = await EmargementCorrectionFactory.merge({
      emargementId: emargement.id,
      changedBy: trainer.id,
      field: 'final_status',
      oldValue: null,
      newValue: 'PRESENT',
    }).create()

    assert.deepEqual(codes, [
      PG_ERRORS.notNullViolation,
      PG_ERRORS.notNullViolation,
      PG_ERRORS.notNullViolation,
    ])
    assert.exists(correctionWithoutOldValue.id)
  })

  test('U28 — Historique conservé : rien n’est supprimé en cascade (ON DELETE RESTRICT)', async ({
    assert,
  }) => {
    const { seance, student, emargement } = await createSeanceWithEmargement()

    const deleteStudentCode = await databaseErrorCode((trx) =>
      trx.from('users').where('id', student.id).delete()
    )
    const deleteSeanceCode = await databaseErrorCode((trx) =>
      trx.from('seances').where('id', seance.id).delete()
    )

    assert.equal(deleteStudentCode, PG_ERRORS.foreignKeyViolation)
    assert.equal(deleteSeanceCode, PG_ERRORS.foreignKeyViolation)
    assert.isNotNull(await Emargement.find(emargement.id))
  })
})
