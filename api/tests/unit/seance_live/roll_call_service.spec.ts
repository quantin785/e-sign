import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import RollCallService from '#services/seance_live/roll_call_service'
import {
  IncompleteRollCallException,
  RollCallAlreadyValidatedException,
  SeanceClosedException,
  StudentNotEnrolledException,
} from '#services/seance_live/roll_call_errors'
import Seance from '#models/seance'
import Emargement from '#models/emargement'
import {
  ACTIVE_STUDENT_COUNT,
  countCorrections,
  countEmargements,
  createActiveStudents,
  createAdmin,
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  entriesFor,
  loadSeance,
  markRollCallValidated,
  markStudents,
  readStatuses,
  seanceStatusOf,
  truncateAllTables,
  validatedAtOf,
} from './roll_call_fixtures.js'

/**
 * Lance l'action et renvoie l'erreur levée, ou `null` si l'action a réussi.
 */
async function captureError(action: () => Promise<unknown>): Promise<any> {
  try {
    await action()
  } catch (error) {
    return error
  }
  return null
}

/** Les cas qui créent une dizaine d'utilisateurs dépassent parfois les 2 s par défaut. */
const SERVICE_TEST_TIMEOUT = 10_000

/** Une séance en cours de F1 sur C1, avec ses inscrits (le scénario de l'énoncé). */
async function createScenario(seanceOverrides: Parameters<typeof createSeance>[2] = {}) {
  const trainer = await createTrainer()
  const classroom = await createClassroom()
  const students = await createActiveStudents(classroom)
  const seance = await createSeance(classroom, trainer, seanceOverrides)
  return { trainer, classroom, students, seance }
}

test.group('RollCallService.getRollCall', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.timeout(SERVICE_TEST_TIMEOUT)

  test('T11 — liste les inscrits ACTIVE triés par nom puis prénom, status null sans ligne', async ({
    assert,
  }) => {
    const trainer = await createTrainer()
    const classroom = await createClassroom()
    const dupont2 = await createStudent(classroom, { lastName: 'Dupont', firstName: 'Zoé' })
    const martin = await createStudent(classroom, { lastName: 'Martin', firstName: 'Paul' })
    const dupont1 = await createStudent(classroom, { lastName: 'Dupont', firstName: 'Alice' })
    const adam = await createStudent(classroom, { lastName: 'Adam', firstName: 'Léa' })
    const zola = await createStudent(classroom, { lastName: 'Zola', firstName: 'Eva' })
    const bernard = await createStudent(classroom, { lastName: 'Bernard', firstName: 'Tom' })
    const createdSeance = await createSeance(classroom, trainer)
    const seance = await loadSeance(createdSeance.id)

    const rollCall = await new RollCallService().getRollCall(seance, true)

    const expectedOrder = [adam, bernard, dupont1, dupont2, martin, zola]
    assert.deepEqual(
      rollCall.students,
      expectedOrder.map((student) => ({
        id: student.id,
        firstName: student.firstName,
        lastName: student.lastName,
        status: null,
      }))
    )
  })

  test('T12 — un inscrit LEFT ou DONE n’apparaît pas, même avec une ligne Emargement', async ({
    assert,
  }) => {
    const trainer = await createTrainer()
    const classroom = await createClassroom()
    const active = await createStudent(classroom)
    const left = await createStudent(classroom, {}, 'LEFT')
    const done = await createStudent(classroom, {}, 'DONE')
    const seance = await createSeance(classroom, trainer)
    await markStudents(seance, [left, done], 'PRESENT')

    const rollCall = await new RollCallService().getRollCall(await loadSeance(seance.id), true)

    assert.deepEqual(
      rollCall.students.map((student) => student.id),
      [active.id]
    )
  })

  test('T13 — reprend les statuts enregistrés et n’expose aucun champ sensible', async ({
    assert,
  }) => {
    const { seance, students } = await createScenario()
    const [present, late] = await markStudents(seance, students.slice(0, 2), 'PRESENT')
    late.status = 'LATE'
    present.merge({
      signature: 'data:image/png;base64,AAAA',
      ipAddress: '10.0.0.1',
      userAgent: 'Mozilla/5.0',
      signedAt: DateTime.now(),
      method: 'QR',
    })
    await present.save()
    await late.save()

    const rollCall = await new RollCallService().getRollCall(await loadSeance(seance.id), true)

    const statuses = rollCall.students.map((student) => student.status)
    assert.sameMembers(statuses.filter((status) => status !== null) as string[], [
      'PRESENT',
      'LATE',
    ])
    assert.lengthOf(
      statuses.filter((status) => status === null),
      ACTIVE_STUDENT_COUNT - 2
    )
    rollCall.students.forEach((student) => {
      assert.sameMembers(Object.keys(student), ['id', 'firstName', 'lastName', 'status'])
    })
    assert.notInclude(JSON.stringify(rollCall), 'AAAA')
  })

  test('T14 — isEditable vaut canAct && non CLOSED && appel non validé', async ({ assert }) => {
    const trainer = await createTrainer()
    const classroom = await createClassroom()
    const service = new RollCallService()
    const planned = await createSeance(classroom, trainer, {
      startsAt: DateTime.now().minus({ days: 9 }),
      endsAt: DateTime.now().minus({ days: 9 }).plus({ hours: 1 }),
    })
    const closed = await createSeance(classroom, trainer, {
      status: 'CLOSED',
      startsAt: DateTime.now().minus({ days: 7 }),
      endsAt: DateTime.now().minus({ days: 7 }).plus({ hours: 1 }),
    })
    const validated = await createSeance(classroom, trainer)
    await markRollCallValidated(validated, trainer)

    const plannedSeance = await loadSeance(planned.id)
    const closedSeance = await loadSeance(closed.id)
    const validatedSeance = await loadSeance(validated.id)
    const results = [
      await service.getRollCall(plannedSeance, true),
      await service.getRollCall(plannedSeance, false),
      await service.getRollCall(closedSeance, true),
      await service.getRollCall(validatedSeance, true),
    ]

    assert.deepEqual(
      results.map((rollCall) => rollCall.isEditable),
      [true, false, false, false]
    )
  })

  test('T15 — aucun inscrit ACTIVE : liste vide, sans erreur', async ({ assert }) => {
    const trainer = await createTrainer()
    const classroom = await createClassroom()
    await createStudent(classroom, {}, 'LEFT')
    const seance = await createSeance(classroom, trainer)

    const rollCall = await new RollCallService().getRollCall(await loadSeance(seance.id), true)

    assert.deepEqual(rollCall.students, [])
    assert.isTrue(rollCall.isEditable)
  })
})

test.group('RollCallService.saveStatuses', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.timeout(SERVICE_TEST_TIMEOUT)

  test('T16 — D2 : le premier enregistrement crée les lignes et passe la séance PLANNED → OPEN', async ({
    assert,
  }) => {
    const { seance, students } = await createScenario()
    const entries = [
      { studentId: students[0].id, status: 'PRESENT' as const },
      { studentId: students[1].id, status: 'LATE' as const },
      { studentId: students[2].id, status: 'ABSENT' as const },
    ]

    const rollCall = await new RollCallService().saveStatuses(seance.id, entries)

    const rows = await Emargement.query().where('seanceId', seance.id)
    const savedSeance = await Seance.findOrFail(seance.id)
    assert.lengthOf(rows, 3)
    assert.sameDeepMembers(
      rows.map((row) => [row.userId, row.status]),
      entries.map((entry) => [entry.studentId, entry.status])
    )
    rows.forEach((row) => {
      assert.isNull(row.finalStatus)
      assert.isNull(row.signedAt)
      assert.isNull(row.method)
      assert.isNull(row.signature)
      assert.isNull(row.enteredBy)
      assert.isNull(row.manualReason)
      assert.isNull(row.ipAddress)
      assert.isNull(row.userAgent)
    })
    assert.equal(savedSeance.status, 'OPEN')
    assert.isNull(savedSeance.rollCallValidatedAt)
    const statuses = rollCall.students.map((student) => student.status)
    assert.lengthOf(
      statuses.filter((status) => status !== null),
      3
    )
    assert.lengthOf(
      statuses.filter((status) => status === null),
      3
    )
  })

  test('T17 — un enregistrement partiel (brouillon) est accepté', async ({ assert }) => {
    const { seance, students } = await createScenario()

    const rollCall = await new RollCallService().saveStatuses(seance.id, [
      { studentId: students[0].id, status: 'PRESENT' },
    ])

    assert.equal(await countEmargements(seance.id), 1)
    assert.lengthOf(
      rollCall.students.filter((student) => student.status === null),
      ACTIVE_STUDENT_COUNT - 1
    )
  })

  test('T18 — un second appel met à jour la ligne existante (une seule ligne par apprenant)', async ({
    assert,
  }) => {
    const { seance, students } = await createScenario()
    const [studentA, studentB, studentC] = students
    const service = new RollCallService()
    await service.saveStatuses(seance.id, [
      { studentId: studentA.id, status: 'PRESENT' },
      { studentId: studentB.id, status: 'PRESENT' },
    ])
    const rowOfA = await Emargement.query()
      .where('seanceId', seance.id)
      .where('userId', studentA.id)
      .firstOrFail()

    await service.saveStatuses(seance.id, [
      { studentId: studentA.id, status: 'ABSENT' },
      { studentId: studentC.id, status: 'LATE' },
    ])

    const updatedRowOfA = await Emargement.query()
      .where('seanceId', seance.id)
      .where('userId', studentA.id)
      .firstOrFail()
    assert.deepEqual(await readStatuses(seance.id), {
      [studentA.id]: 'ABSENT',
      [studentB.id]: 'PRESENT',
      [studentC.id]: 'LATE',
    })
    assert.equal(updatedRowOfA.id, rowOfA.id)
  })

  test('T19 — avant validation, changer un statut n’est pas une correction', async ({ assert }) => {
    const { seance, students } = await createScenario()
    const service = new RollCallService()
    await service.saveStatuses(seance.id, entriesFor(students.slice(0, 2), 'PRESENT'))

    await service.saveStatuses(seance.id, entriesFor(students.slice(0, 1), 'ABSENT'))

    const rows = await Emargement.query().where('seanceId', seance.id)
    assert.equal(await countCorrections(seance.id), 0)
    rows.forEach((row) => assert.isNull(row.finalStatus))
  })

  test('T20 — refuse un studentId non inscrit ACTIVE dans la classe de la séance', async ({
    assert,
  }) => {
    const { seance, classroom, trainer } = await createScenario()
    const left = await createStudent(classroom, {}, 'LEFT')
    const done = await createStudent(classroom, {}, 'DONE')
    const otherClassroom = await createClassroom()
    const otherClassStudent = await createStudent(otherClassroom)
    const invalidIds = [left.id, done.id, otherClassStudent.id, 999999, trainer.id]

    const errors = []
    for (const studentId of invalidIds) {
      errors.push(
        await captureError(() =>
          new RollCallService().saveStatuses(seance.id, [{ studentId, status: 'PRESENT' }])
        )
      )
    }

    errors.forEach((error) => assert.instanceOf(error, StudentNotEnrolledException))
    assert.equal(await countEmargements(seance.id), 0)
    assert.equal(await seanceStatusOf(seance.id), 'PLANNED')
  })

  test('T21 — atomicité : une entrée invalide parmi des valides n’écrit rien', async ({
    assert,
  }) => {
    const { seance, students } = await createScenario()
    const outsider = await createStudent(await createClassroom())
    const entries = [
      ...entriesFor(students.slice(0, 3), 'PRESENT'),
      ...entriesFor([outsider], 'LATE'),
    ]

    const error = await captureError(() => new RollCallService().saveStatuses(seance.id, entries))

    assert.instanceOf(error, StudentNotEnrolledException)
    assert.equal(await countEmargements(seance.id), 0)
    assert.equal(await seanceStatusOf(seance.id), 'PLANNED')
  })

  test('T22 — R7 formateur : après validation, saveStatuses est refusé et rien ne change', async ({
    assert,
  }) => {
    const { seance, students, trainer } = await createScenario()
    await markStudents(seance, students, 'PRESENT')
    await markRollCallValidated(seance, trainer)
    const validatedAtBefore = await validatedAtOf(seance.id)

    const error = await captureError(() =>
      new RollCallService().saveStatuses(seance.id, entriesFor(students.slice(0, 1), 'ABSENT'))
    )

    const statuses = Object.values(await readStatuses(seance.id))
    const seanceAfter = await Seance.findOrFail(seance.id)
    assert.instanceOf(error, RollCallAlreadyValidatedException)
    assert.deepEqual(statuses, Array(ACTIVE_STUDENT_COUNT).fill('PRESENT'))
    assert.equal(seanceAfter.rollCallValidatedAt!.toMillis(), validatedAtBefore!.toMillis())
  })

  test('T23 — une séance CLOSED est refusée, avant même la règle « déjà validé »', async ({
    assert,
  }) => {
    const { seance, students } = await createScenario({ status: 'CLOSED' })
    const otherTrainer = await createTrainer()
    const validatedAndClosed = await createSeance(await createClassroom(), otherTrainer, {
      status: 'CLOSED',
      rollCallValidatedAt: DateTime.now(),
      rollCallValidatedBy: otherTrainer.id,
    })
    const entries = entriesFor(students.slice(0, 1), 'PRESENT')

    const errorNotValidated = await captureError(() =>
      new RollCallService().saveStatuses(seance.id, entries)
    )
    const errorValidated = await captureError(() =>
      new RollCallService().saveStatuses(validatedAndClosed.id, entries)
    )

    assert.instanceOf(errorNotValidated, SeanceClosedException)
    assert.instanceOf(errorValidated, SeanceClosedException)
    assert.equal(await countEmargements(seance.id), 0)
    assert.equal(await countEmargements(validatedAndClosed.id), 0)
  })

  test('T24 — une séance déjà OPEN reste OPEN, sans toucher à roll_call_validated_*', async ({
    assert,
  }) => {
    const { seance, students } = await createScenario({ status: 'OPEN' })

    await new RollCallService().saveStatuses(seance.id, entriesFor(students.slice(0, 2), 'LATE'))

    const savedSeance = await Seance.findOrFail(seance.id)
    assert.equal(savedSeance.status, 'OPEN')
    assert.isNull(savedSeance.rollCallValidatedAt)
    assert.isNull(savedSeance.rollCallValidatedBy)
  })
})

test.group('RollCallService.validate', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.timeout(SERVICE_TEST_TIMEOUT)

  test('T25 — R7 formateur : refuse s’il manque des statuts, avec le nombre exact', async ({
    assert,
  }) => {
    const { seance, students, trainer } = await createScenario()
    await markStudents(seance, students.slice(0, 4), 'PRESENT')

    const error = await captureError(() => new RollCallService().validate(seance.id, trainer))

    const savedSeance = await Seance.findOrFail(seance.id)
    assert.instanceOf(error, IncompleteRollCallException)
    assert.equal(error.message, 'Il manque le statut de 2 apprenant(s).')
    assert.isNull(savedSeance.rollCallValidatedAt)
    assert.isNull(savedSeance.rollCallValidatedBy)
    assert.equal(savedSeance.status, 'PLANNED')
  })

  test('T26 — statuts partiels puis complétés : refus, puis validation réussie', async ({
    assert,
  }) => {
    const { seance, students, trainer } = await createScenario()
    const service = new RollCallService()
    await service.saveStatuses(seance.id, entriesFor(students.slice(0, 3), 'PRESENT'))

    const firstError = await captureError(() => service.validate(seance.id, trainer))
    await service.saveStatuses(seance.id, entriesFor(students.slice(3), 'ABSENT'))
    const secondError = await captureError(() => service.validate(seance.id, trainer))

    assert.instanceOf(firstError, IncompleteRollCallException)
    assert.equal(firstError.message, 'Il manque le statut de 3 apprenant(s).')
    assert.isNull(secondError)
    assert.equal(await countEmargements(seance.id), ACTIVE_STUDENT_COUNT)
  })

  test('T27 — validation complète : date serveur, auteur = l’utilisateur passé, séance OPEN', async ({
    assert,
  }) => {
    const { seance, students, trainer } = await createScenario()
    await markStudents(seance, students, 'PRESENT')
    const before = DateTime.now()

    await new RollCallService().validate(seance.id, trainer)

    const after = DateTime.now()
    const savedSeance = await Seance.findOrFail(seance.id)
    const rows = await Emargement.query().where('seanceId', seance.id)
    assert.isTrue(savedSeance.rollCallValidatedAt! >= before)
    assert.isTrue(savedSeance.rollCallValidatedAt! <= after)
    assert.equal(savedSeance.rollCallValidatedBy, trainer.id)
    assert.equal(savedSeance.status, 'OPEN')
    rows.forEach((row) => assert.isNull(row.finalStatus))
    assert.equal(await countCorrections(seance.id), 0)
  })

  test('T28 — classe sans inscrit ACTIVE : la validation réussit et passe PLANNED → OPEN', async ({
    assert,
  }) => {
    const trainer = await createTrainer()
    const classroom = await createClassroom()
    const seance = await createSeance(classroom, trainer)

    await new RollCallService().validate(seance.id, trainer)

    const savedSeance = await Seance.findOrFail(seance.id)
    assert.isNotNull(savedSeance.rollCallValidatedAt)
    assert.equal(savedSeance.status, 'OPEN')
    assert.equal(await countEmargements(seance.id), 0)
  })

  test('T29 — seuls les inscrits ACTIVE comptent : un LEFT ou DONE sans statut ne bloque pas', async ({
    assert,
  }) => {
    const trainer = await createTrainer()
    const classroom = await createClassroom()
    const active = [await createStudent(classroom), await createStudent(classroom)]
    const left = await createStudent(classroom, {}, 'LEFT')
    await createStudent(classroom, {}, 'DONE')
    const seance = await createSeance(classroom, trainer)
    await markStudents(seance, active, 'PRESENT')

    const errorWithoutRowForLeft = await captureError(() =>
      new RollCallService().validate(seance.id, trainer)
    )
    const secondSeance = await createSeance(classroom, trainer, {
      startsAt: DateTime.now().plus({ days: 2 }),
      endsAt: DateTime.now().plus({ days: 2, hours: 1 }),
    })
    await markStudents(secondSeance, [...active, left], 'PRESENT')
    const errorWithRowForLeft = await captureError(() =>
      new RollCallService().validate(secondSeance.id, trainer)
    )

    assert.isNull(errorWithoutRowForLeft)
    assert.isNull(errorWithRowForLeft)
  })

  test('T30 — seconde validation : refusée, valeurs inchangées', async ({ assert }) => {
    const { seance, students, trainer } = await createScenario()
    const admin = await createAdmin()
    await markStudents(seance, students, 'PRESENT')
    const service = new RollCallService()
    await service.validate(seance.id, trainer)
    const validated = await Seance.findOrFail(seance.id)

    const error = await captureError(() => service.validate(seance.id, admin))

    const after = await Seance.findOrFail(seance.id)
    assert.instanceOf(error, RollCallAlreadyValidatedException)
    assert.equal(after.rollCallValidatedAt!.toMillis(), validated.rollCallValidatedAt!.toMillis())
    assert.equal(after.rollCallValidatedBy, trainer.id)
  })

  test('T31 — séance CLOSED : refusée même avec un appel complet', async ({ assert }) => {
    const { seance, students, trainer } = await createScenario({ status: 'CLOSED' })
    await markStudents(seance, students, 'PRESENT')

    const error = await captureError(() => new RollCallService().validate(seance.id, trainer))

    assert.instanceOf(error, SeanceClosedException)
    assert.isNull(await validatedAtOf(seance.id))
  })
})

/**
 * Ces tests ont besoin de vrais commits (verrou de ligne entre deux transactions) :
 * pas de transaction globale, on vide les tables avant et après chaque test.
 */
test.group('RollCallService : concurrence', (group) => {
  group.each.setup(truncateAllTables)
  group.each.teardown(truncateAllTables)
  group.each.timeout(20_000)

  test('T33 — saveStatuses et validate simultanés : aucun statut modifié après la validation', async ({
    assert,
  }) => {
    const ATTEMPTS = 5
    const { seance, students, trainer } = await createScenario()
    await markStudents(seance, students, 'PRESENT')
    const service = new RollCallService()
    const changedStudent = students[0]

    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      await resetSeance(seance)

      const [saveResult, validateResult] = await Promise.allSettled([
        service.saveStatuses(seance.id, entriesFor([changedStudent], 'ABSENT')),
        service.validate(seance.id, trainer),
      ])

      const statuses = await readStatuses(seance.id)
      const finalStatus = statuses[changedStudent.id]
      assert.equal(validateResult.status, 'fulfilled')
      if (saveResult.status === 'fulfilled') {
        // Le PUT est passé avant la validation : le nouveau statut est validé.
        assert.equal(finalStatus, 'ABSENT')
      } else {
        // La validation est passée la première : le PUT est refusé et le statut ne bouge pas.
        assert.instanceOf(saveResult.reason, RollCallAlreadyValidatedException)
        assert.equal(finalStatus, 'PRESENT')
      }
    }
  })
})

/** Remet l'appel complet (tous Présents) et non validé, pour recommencer une course. */
async function resetSeance(seance: Seance) {
  await db.from('emargements').where('seance_id', seance.id).update({ status: 'PRESENT' })
  await db
    .from('seances')
    .where('id', seance.id)
    .update({ roll_call_validated_at: null, roll_call_validated_by: null, status: 'OPEN' })
}
