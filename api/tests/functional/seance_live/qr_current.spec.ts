import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { ACCESS_DENIED, NOT_LOGGED_IN } from '../socle/auth_requests.js'
import {
  alignedWindowStart,
  countQrCodes,
  createAdmin,
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  freezeNowAt,
  markRollCallValidated,
  readQr,
} from '../../unit/seance_live/roll_call_fixtures.js'
import { QR_DISPLAY_KEYS, QR_NOT_CREATED, getCurrentQr, postQr } from './qr_requests.js'

const SECOND = 1000

/** Séance en cours de F1 sur C1, appel validé, plus F2, un admin et un apprenant de C1. */
async function createScenario() {
  const trainer = await createTrainer()
  const otherTrainer = await createTrainer()
  const admin = await createAdmin()
  const classroom = await createClassroom()
  const student = await createStudent(classroom)
  const seance = await createSeance(classroom, trainer)
  await markRollCallValidated(seance, trainer)
  return { trainer, otherTrainer, admin, student, seance }
}

test.group('GET /api/seances/:id/qr/current', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => freezeNowAt(Date.now())())

  test('T35 — nominal : après un POST, F1 reçoit 200 QrDisplay sans secret, et rien n’est écrit', async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createScenario()
    const windowStart = alignedWindowStart()
    freezeNowAt(windowStart + 2 * SECOND)
    const created = await postQr(client, seance.id, trainer)
    const rowBefore = await readQr(seance.id)
    freezeNowAt(windowStart + 15 * SECOND)

    const response = await getCurrentQr(client, seance.id, trainer)

    const rowAfter = await readQr(seance.id)
    response.assertStatus(200)
    assert.deepEqual(Object.keys(response.body()).sort(), QR_DISPLAY_KEYS)
    assert.equal(response.body().code, created.body().code)
    assert.equal(response.body().secondsRemaining, 15)
    assert.notInclude(response.text(), rowBefore.secret)
    assert.equal(await countQrCodes(seance.id), 1)
    assert.equal(rowAfter.updated_at?.getTime(), rowBefore.updated_at?.getTime())
  })

  test('T36 — avant tout POST : 404 « pas encore affiché », et le GET ne crée pas de QR', async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createScenario()

    const first = await getCurrentQr(client, seance.id, trainer)
    const second = await getCurrentQr(client, seance.id, trainer)

    first.assertStatus(404)
    first.assertBody(QR_NOT_CREATED)
    second.assertStatus(404)
    second.assertBody(QR_NOT_CREATED)
    assert.equal(await countQrCodes(seance.id), 0)
  })

  test('T37 — ADMIN : 200 avec le même code', async ({ client, assert }) => {
    const { trainer, admin, seance } = await createScenario()
    freezeNowAt(alignedWindowStart() + 5 * SECOND)
    const created = await postQr(client, seance.id, trainer)

    const response = await getCurrentQr(client, seance.id, admin)

    response.assertStatus(200)
    assert.equal(response.body().code, created.body().code)
  })

  test('T38 — R1 formateur : F2 reçoit 403, sans code dans le corps', async ({
    client,
    assert,
  }) => {
    const { trainer, otherTrainer, seance } = await createScenario()
    const created = await postQr(client, seance.id, trainer)

    const response = await getCurrentQr(client, seance.id, otherTrainer)

    response.assertStatus(403)
    response.assertBody(ACCESS_DENIED)
    assert.notInclude(response.text(), created.body().code)
  })

  test('T39 — un apprenant inscrit à C1 reçoit 403, sans code', async ({ client, assert }) => {
    const { trainer, student, seance } = await createScenario()
    const created = await postQr(client, seance.id, trainer)

    const response = await getCurrentQr(client, seance.id, student)

    response.assertStatus(403)
    assert.notInclude(response.text(), created.body().code)
  })

  test('T40 — non connecté : 401', async ({ client }) => {
    const { trainer, seance } = await createScenario()
    await postQr(client, seance.id, trainer)

    const response = await getCurrentQr(client, seance.id)

    response.assertStatus(401)
    response.assertBody(NOT_LOGGED_IN)
  })
})
