import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { ACCESS_DENIED, NOT_LOGGED_IN } from '../socle/auth_requests.js'
import {
  createAdmin,
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  markStudents,
} from '../../unit/seance_live/roll_call_fixtures.js'
import { markSigned } from '../../unit/scan/scan_fixtures.js'
import { NOT_FOUND, getLive } from './roll_call_requests.js'

const SIGNED_AT = DateTime.fromISO('2026-12-17T09:05:00.000Z')
const LIVE_STUDENT_KEYS = ['firstName', 'id', 'lastName', 'method', 'signedAt', 'status']

/**
 * S1 de F1 sur C1 avec trois inscrits dans l'ordre alphabétique :
 * A (Aaa, signé en QR), B (Bbb, présent non signé) et C (Ccc, absent). Plus F2, un admin et S2 d'une autre classe.
 */
async function createLiveScenario() {
  const trainer = await createTrainer()
  const otherTrainer = await createTrainer()
  const admin = await createAdmin()
  const classroom = await createClassroom()
  const studentA = await createStudent(classroom, { firstName: 'Alice', lastName: 'Aaa' })
  const studentB = await createStudent(classroom, { firstName: 'Bruno', lastName: 'Bbb' })
  const studentC = await createStudent(classroom, { firstName: 'Chloé', lastName: 'Ccc' })
  const seance = await createSeance(classroom, trainer)
  await markStudents(seance, [studentA, studentB], 'PRESENT')
  await markStudents(seance, [studentC], 'ABSENT')
  await markSigned(seance.id, studentA.id, SIGNED_AT)
  return { trainer, otherTrainer, admin, classroom, studentA, studentB, studentC, seance }
}

test.group('GET /api/seances/:id/live', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test("T18 — nominal : F1 reçoit 200 { seance, students } avec les clés exactes d'un LiveStudent", async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createLiveScenario()

    const response = await getLive(client, seance.id, trainer)

    response.assertStatus(200)
    const body = response.body()
    assert.deepEqual(Object.keys(body).sort(), ['seance', 'students'])
    assert.equal(body.seance.id, seance.id)
    body.students.forEach((student: object) => {
      assert.deepEqual(Object.keys(student).sort(), LIVE_STUDENT_KEYS)
    })
    const [rowA, rowB, rowC] = body.students
    assert.equal(DateTime.fromISO(rowA.signedAt).toMillis(), SIGNED_AT.toMillis())
    assert.equal(rowA.method, 'QR')
    assert.isNull(rowB.signedAt)
    assert.isNull(rowB.method)
    assert.isNull(rowC.signedAt)
    assert.isNull(rowC.method)
    assert.deepEqual(
      body.students.map((student: any) => student.status),
      ['PRESENT', 'PRESENT', 'ABSENT']
    )
  })

  test("T19 — R1 admin : l'admin lit la séance d'un formateur", async ({ client, assert }) => {
    const { admin, seance } = await createLiveScenario()

    const response = await getLive(client, seance.id, admin)

    response.assertStatus(200)
    const body = response.body()
    assert.deepEqual(Object.keys(body).sort(), ['seance', 'students'])
    assert.lengthOf(body.students, 3)
  })

  const VISITORS = ['VISITOR', 'ENROLLED_STUDENT', 'OTHER_TRAINER'] as const
  VISITORS.forEach((who) => {
    test(`T20 — droits : visiteur 401, apprenant inscrit 403, autre formateur 403, et rien n'est divulgué (${who})`, async ({
      client,
      assert,
    }) => {
      const { seance, studentA, otherTrainer } = await createLiveScenario()
      const users = { VISITOR: undefined, ENROLLED_STUDENT: studentA, OTHER_TRAINER: otherTrainer }

      const response = await getLive(client, seance.id, users[who])

      response.assertStatus(who === 'VISITOR' ? 401 : 403)
      response.assertBody(who === 'VISITOR' ? NOT_LOGGED_IN : ACCESS_DENIED)
      assert.deepEqual(Object.keys(response.body()), ['message'])
    })
  })

  test('T21 — séance inexistante : 404', async ({ client }) => {
    const { trainer } = await createLiveScenario()

    const response = await getLive(client, 999999, trainer)

    response.assertStatus(404)
    response.assertBody(NOT_FOUND)
  })

  test("T22 — données personnelles : ni signature, ni IP, ni user agent, ni finalStatus, ni la donnée d'une autre séance ou d'un non-inscrit", async ({
    client,
    assert,
  }) => {
    const { trainer, studentA, seance, classroom } = await createLiveScenario()
    await db
      .from('emargements')
      .where('seance_id', seance.id)
      .where('user_id', studentA.id)
      .update({
        signature: 'data:image/png;base64,SIGNATUREreconnaissable0123',
        ip_address: '198.51.100.77',
        user_agent: 'AgentReconnaissable/9.9',
        final_status: 'PRESENT',
      })
    const leftStudent = await createStudent(classroom, { lastName: 'Partiàlavolée' }, 'LEFT')
    await markStudents(seance, [leftStudent], 'PRESENT')
    const otherClassroom = await createClassroom()
    const otherStudent = await createStudent(otherClassroom, { lastName: 'Ailleurslabas' })
    const otherSeance = await createSeance(otherClassroom, await createTrainer())
    await markStudents(otherSeance, [otherStudent], 'PRESENT')
    await markSigned(otherSeance.id, otherStudent.id, SIGNED_AT)

    const response = await getLive(client, seance.id, trainer)

    response.assertStatus(200)
    const text = response.text()
    assert.notInclude(text, 'SIGNATUREreconnaissable')
    assert.notInclude(text, '198.51.100.77')
    assert.notInclude(text, 'AgentReconnaissable')
    assert.notInclude(text, studentA.email)
    assert.notInclude(text, 'Partiàlavolée')
    assert.notInclude(text, 'Ailleurslabas')
    ;['"signature"', '"ipAddress"', '"userAgent"', '"finalStatus"', '"email"'].forEach((key) => {
      assert.notInclude(text, key)
    })
  })
})
