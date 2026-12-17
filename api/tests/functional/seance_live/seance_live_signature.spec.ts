import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import type { ApiClient } from '@japa/api-client'
import type User from '#models/user'
import { ACCESS_DENIED, NOT_LOGGED_IN } from '../socle/auth_requests.js'
import {
  createAdmin,
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  markStudents,
} from '../../unit/seance_live/roll_call_fixtures.js'
import { OTHER_SIGNATURE, SIGNATURE, markSigned } from '../../unit/scan/scan_fixtures.js'
import { NOT_FOUND } from './roll_call_requests.js'

const SIGNED_AT = DateTime.fromISO('2026-12-17T09:05:00.000Z')

/** GET de l'image de signature ; sans `user`, la requête est anonyme. */
function getSignature(
  client: ApiClient,
  seanceId: number | string,
  studentId: number | string,
  user?: User
) {
  const request = client.get(`/api/seances/${seanceId}/signatures/${studentId}`)
  return user ? request.loginAs(user) : request
}

/**
 * S1 de F1 (classe C1) : A a signé (SIGNATURE), B est présent sans avoir signé.
 * S2 d'une autre classe : X y a signé (OTHER_SIGNATURE) et n'est pas inscrit en C1.
 */
async function createSignatureScenario() {
  const trainer = await createTrainer()
  const otherTrainer = await createTrainer()
  const admin = await createAdmin()
  const classroom = await createClassroom()
  const studentA = await createStudent(classroom)
  const studentB = await createStudent(classroom)
  const seance = await createSeance(classroom, trainer)
  await markStudents(seance, [studentA, studentB], 'PRESENT')
  await markSigned(seance.id, studentA.id, SIGNED_AT, SIGNATURE)

  const otherClassroom = await createClassroom()
  const studentX = await createStudent(otherClassroom)
  const otherSeance = await createSeance(otherClassroom, otherTrainer)
  await markStudents(otherSeance, [studentX], 'PRESENT')
  await markSigned(otherSeance.id, studentX.id, SIGNED_AT, OTHER_SIGNATURE)
  return { trainer, otherTrainer, admin, studentA, studentB, studentX, seance }
}

test.group('GET /api/seances/:id/signatures/:studentId', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('T58 — le formateur de la séance reçoit 200 avec la data URL de la signature', async ({
    client,
    assert,
  }) => {
    const { trainer, studentA, seance } = await createSignatureScenario()

    const response = await getSignature(client, seance.id, studentA.id, trainer)

    response.assertStatus(200)
    response.assertBody({ signature: SIGNATURE })
    assert.deepEqual(Object.keys(response.body()), ['signature'])
  })

  test("T59 — R1 admin : l'admin reçoit 200 avec la signature", async ({ client }) => {
    const { admin, studentA, seance } = await createSignatureScenario()

    const response = await getSignature(client, seance.id, studentA.id, admin)

    response.assertStatus(200)
    response.assertBody({ signature: SIGNATURE })
  })

  test('T60 — R12 formateur : un autre formateur reçoit 403', async ({ client }) => {
    const { otherTrainer, studentA, seance } = await createSignatureScenario()

    const response = await getSignature(client, seance.id, studentA.id, otherTrainer)

    response.assertStatus(403)
    response.assertBody(ACCESS_DENIED)
  })

  test('T61 — R1 apprenant : un apprenant, même le signataire, reçoit 403', async ({ client }) => {
    const { studentA, seance } = await createSignatureScenario()

    const response = await getSignature(client, seance.id, studentA.id, studentA)

    response.assertStatus(403)
    response.assertBody(ACCESS_DENIED)
  })

  test("T62 — 404 pour un apprenant qui n'a pas signé, et jamais la signature d'une autre séance", async ({
    client,
    assert,
  }) => {
    const { trainer, studentB, studentX, seance } = await createSignatureScenario()

    const notSigned = await getSignature(client, seance.id, studentB.id, trainer)
    const fromOtherSeance = await getSignature(client, seance.id, studentX.id, trainer)

    notSigned.assertStatus(404)
    notSigned.assertBody(NOT_FOUND)
    fromOtherSeance.assertStatus(404)
    assert.notInclude(JSON.stringify(fromOtherSeance.body()), OTHER_SIGNATURE)
  })

  test('T63 — sans session, la réponse est 401', async ({ client }) => {
    const { studentA, seance } = await createSignatureScenario()

    const response = await getSignature(client, seance.id, studentA.id)

    response.assertStatus(401)
    response.assertBody(NOT_LOGGED_IN)
  })
})
