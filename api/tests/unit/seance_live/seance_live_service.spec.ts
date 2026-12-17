import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import RollCallService from '#services/seance_live/roll_call_service'
import SeanceLiveService from '#services/seance_live/seance_live_service'
import {
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  loadSeance,
  markStudents,
} from './roll_call_fixtures.js'
import { markSigned } from '../scan/scan_fixtures.js'

const service = new SeanceLiveService()
const SIGNED_AT = DateTime.fromISO('2026-12-17T09:05:00.000Z')

/** Séance en cours de la classe donnée, par un nouveau formateur, relue avec ses relations. */
async function createLoadedSeance(classroom: Awaited<ReturnType<typeof createClassroom>>) {
  const seance = await createSeance(classroom, await createTrainer())
  return loadSeance(seance.id)
}

test.group('SeanceLiveService.getLiveState', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test("T15 — les élèves sont les inscrits ACTIVE de la classe de la séance, triés par nom puis prénom, dans l'ordre de l'appel", async ({
    assert,
  }) => {
    const classroom = await createClassroom()
    const otherClassroom = await createClassroom()
    const martinZoe = await createStudent(classroom, { lastName: 'Martin', firstName: 'Zoé' })
    const durand = await createStudent(classroom, { lastName: 'Durand', firstName: 'Paul' })
    const martinAlice = await createStudent(classroom, { lastName: 'Martin', firstName: 'Alice' })
    const left = await createStudent(classroom, {}, 'LEFT')
    const done = await createStudent(classroom, {}, 'DONE')
    await createStudent(otherClassroom, { lastName: 'Ailleurs' })
    const seance = await createLoadedSeance(classroom)
    await markStudents(seance, [left, done], 'PRESENT')
    const otherSeance = await createLoadedSeance(classroom)
    await markStudents(otherSeance, [martinAlice], 'PRESENT')
    await markSigned(otherSeance.id, martinAlice.id, SIGNED_AT)

    const live = await service.getLiveState(seance)

    const ids = live.students.map((student) => student.id)
    assert.deepEqual(ids, [durand.id, martinAlice.id, martinZoe.id])
    const rollCall = await new RollCallService().getRollCall(seance, false)
    assert.deepEqual(
      ids,
      rollCall.students.map((student) => student.id)
    )
    assert.isNull(live.students[1].signedAt)
    assert.isNull(live.students[1].status)
  })

  test("T16 — un inscrit sans ligne d'émargement a status, signedAt et method nuls ; une ligne d'appel non signée a son status et signedAt nul", async ({
    assert,
  }) => {
    const classroom = await createClassroom()
    const studentA = await createStudent(classroom, { lastName: 'Aaa' })
    const studentB = await createStudent(classroom, { lastName: 'Bbb' })
    const seance = await createLoadedSeance(classroom)
    await markStudents(seance, [studentA], 'LATE')
    const emptySeance = await createLoadedSeance(await createClassroom())

    const live = await service.getLiveState(seance)
    const emptyLive = await service.getLiveState(emptySeance)

    const [rowA, rowB] = live.students
    assert.equal(rowA.id, studentA.id)
    assert.equal(rowA.status, 'LATE')
    assert.isNull(rowA.signedAt)
    assert.isNull(rowA.method)
    assert.equal(rowB.id, studentB.id)
    assert.isNull(rowB.status)
    assert.isNull(rowB.signedAt)
    assert.isNull(rowB.method)
    assert.deepEqual(emptyLive.students, [])
  })

  test("T17 — une ligne signée donne signedAt en ISO et method ; chaque élève n'a que les clés id, firstName, lastName, status, signedAt, method", async ({
    assert,
  }) => {
    const classroom = await createClassroom()
    const studentA = await createStudent(classroom, { lastName: 'Aaa' })
    const studentB = await createStudent(classroom, { lastName: 'Bbb' })
    const seance = await createLoadedSeance(classroom)
    await markStudents(seance, [studentA, studentB], 'PRESENT')
    await markSigned(
      seance.id,
      studentA.id,
      SIGNED_AT,
      'data:image/png;base64,SIGNATUREreconnaissable'
    )
    await db
      .from('emargements')
      .where('seance_id', seance.id)
      .where('user_id', studentA.id)
      .update({ final_status: 'PRESENT', user_agent: 'AgentReconnaissable/9.9' })
    await markSigned(seance.id, studentB.id, SIGNED_AT.plus({ minutes: 3 }))
    await db
      .from('emargements')
      .where('seance_id', seance.id)
      .where('user_id', studentB.id)
      .update({ method: 'MANUAL', manual_reason: 'Motif de test', entered_by: seance.trainerId })

    const live = await service.getLiveState(seance)

    const [rowA, rowB] = live.students
    assert.equal(DateTime.fromISO(rowA.signedAt!).toMillis(), SIGNED_AT.toMillis())
    assert.equal(rowA.method, 'QR')
    assert.equal(
      DateTime.fromISO(rowB.signedAt!).toMillis(),
      SIGNED_AT.plus({ minutes: 3 }).toMillis()
    )
    assert.equal(rowB.method, 'MANUAL')
    live.students.forEach((student) => {
      assert.deepEqual(Object.keys(student).sort(), [
        'firstName',
        'id',
        'lastName',
        'method',
        'signedAt',
        'status',
      ])
    })
    const text = JSON.stringify(live.students)
    assert.notInclude(text, 'SIGNATUREreconnaissable')
    assert.notInclude(text, '198.51.100.1')
    assert.notInclude(text, 'AgentReconnaissable')
    assert.notInclude(text, 'finalStatus')
    assert.notInclude(text, studentA.email)
  })
})
