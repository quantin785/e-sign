import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import QrService from '#services/seance_live/qr_service'
import { FACTORY_PASSWORD } from '#database/factories/user_factory'
import { ACCESS_DENIED, INVALID_CSRF, NOT_LOGGED_IN } from '../socle/auth_requests.js'
import { TestBrowser } from '../socle/test_browser.js'
import {
  alignedWindowStart,
  countQrCodes,
  createAdmin,
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  freezeNowAt,
  loadSeance,
  markRollCallValidated,
  readQr,
} from '../../unit/seance_live/roll_call_fixtures.js'
import { NOT_FOUND } from './roll_call_requests.js'
import { QR_DISPLAY_KEYS, ROLL_CALL_NOT_VALIDATED, postQr, qrUrl } from './qr_requests.js'

const SECOND = 1000

/** Séance en cours de F1 sur C1, appel validé, plus F2, un admin et un apprenant de C1. */
async function createScenario(isValidated = true) {
  const trainer = await createTrainer()
  const otherTrainer = await createTrainer()
  const admin = await createAdmin()
  const classroom = await createClassroom()
  const student = await createStudent(classroom)
  const seance = await createSeance(classroom, trainer)
  if (isValidated) await markRollCallValidated(seance, trainer)
  return { trainer, otherTrainer, admin, classroom, student, seance }
}

test.group('POST /api/seances/:id/qr', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => freezeNowAt(Date.now())())

  test('T21 — le code délivré est celui que le scan acceptera (scanPath et verifyCode)', async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createScenario()
    freezeNowAt(alignedWindowStart() + 5 * SECOND)

    const response = await postQr(client, seance.id, trainer)

    const { code, scanPath } = response.body()
    const query = new URLSearchParams(scanPath.split('?')[1])
    assert.equal(query.get('seance'), String(seance.id))
    assert.equal(query.get('code'), code)
    assert.isTrue(await new QrService().verifyCode(seance.id, code))
  })

  test('T22 — les routes ne sont pas atteignables par la mauvaise méthode (aucune écriture en GET)', async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createScenario()

    const getOnStore = await client.get(qrUrl(seance.id)).loginAs(trainer)
    const postOnCurrent = await client
      .post(`${qrUrl(seance.id)}/current`)
      .json({})
      .withCsrfToken()
      .loginAs(trainer)

    assert.include([404, 405], getOnStore.status())
    assert.include([404, 405], postOnCurrent.status())
    assert.equal(await countQrCodes(seance.id), 0)
  })

  test('T23 — nominal : F1 sur S1 appel validé reçoit 200 QrDisplay et une ligne est créée', async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createScenario()
    freezeNowAt(alignedWindowStart() + 10 * SECOND)

    const response = await postQr(client, seance.id, trainer)

    const savedSeance = await loadSeance(seance.id)
    const row = await readQr(seance.id)
    response.assertStatus(200)
    assert.deepEqual(Object.keys(response.body()).sort(), QR_DISPLAY_KEYS)
    assert.equal(response.body().seanceId, seance.id)
    assert.equal(response.body().secondsRemaining, 20)
    assert.equal(response.body().rotationSeconds, 30)
    assert.equal(response.body().expiresAt, savedSeance.endsAt.toISO())
    assert.equal(await countQrCodes(seance.id), 1)
    assert.equal(row.created_by, trainer.id)
  })

  test('T24 — sécurité : le secret n’apparaît nulle part dans la réponse', async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createScenario()

    const response = await postQr(client, seance.id, trainer)

    const row = await readQr(seance.id)
    const rawResponse = response.text() + JSON.stringify(response.headers())
    assert.notInclude(rawResponse, row.secret)
    assert.notInclude(rawResponse, 'secret')
    assert.notInclude(rawResponse, 'createdBy')
  })

  test('T25 — un second POST renvoie aussi 200 avec le même code (route idempotente)', async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createScenario()
    const windowStart = alignedWindowStart()
    freezeNowAt(windowStart + 3 * SECOND)
    const first = await postQr(client, seance.id, trainer)
    freezeNowAt(windowStart + 8 * SECOND)

    const second = await postQr(client, seance.id, trainer)

    second.assertStatus(200)
    assert.equal(second.body().code, first.body().code)
    assert.equal(await countQrCodes(seance.id), 1)
  })

  test('T26 — created_by vient de la session : les champs du corps sont ignorés', async ({
    client,
    assert,
  }) => {
    const { trainer, otherTrainer, seance } = await createScenario()
    const body = {
      createdBy: otherTrainer.id,
      secret: 'impose',
      seanceId: seance.id + 1000,
      expiresAt: DateTime.now().plus({ years: 1 }).toISO(),
    }

    const response = await postQr(client, seance.id, trainer, body)

    const row = await readQr(seance.id)
    const savedSeance = await loadSeance(seance.id)
    response.assertStatus(200)
    assert.equal(row.created_by, trainer.id)
    assert.notEqual(row.secret, 'impose')
    assert.equal(response.body().seanceId, seance.id)
    assert.equal(DateTime.fromJSDate(row.expires_at).toMillis(), savedSeance.endsAt.toMillis())
  })

  test('T27 — ADMIN affiche le QR de la séance en cours d’un formateur : 200, created_by = admin', async ({
    client,
    assert,
  }) => {
    const { admin, seance } = await createScenario()

    const response = await postQr(client, seance.id, admin)

    const row = await readQr(seance.id)
    response.assertStatus(200)
    assert.equal(row.created_by, admin.id)
  })

  test('T28 — R1 formateur : F2 reçoit 403, aucune ligne', async ({ client, assert }) => {
    const { otherTrainer, seance } = await createScenario()

    const response = await postQr(client, seance.id, otherTrainer)

    response.assertStatus(403)
    response.assertBody(ACCESS_DENIED)
    assert.equal(await countQrCodes(seance.id), 0)
  })

  test('T29 — un apprenant inscrit à C1 reçoit 403, aucune ligne', async ({ client, assert }) => {
    const { student, seance } = await createScenario()

    const response = await postQr(client, seance.id, student)

    response.assertStatus(403)
    assert.equal(await countQrCodes(seance.id), 0)
  })

  test('T30 — non connecté : 401, aucune ligne', async ({ client, assert }) => {
    const { seance } = await createScenario()

    const response = await postQr(client, seance.id)

    response.assertStatus(401)
    response.assertBody(NOT_LOGGED_IN)
    assert.equal(await countQrCodes(seance.id), 0)
  })

  test('T31 — R2 formateur : F1 sur sa séance à venir (appel marqué validé) reçoit 403', async ({
    client,
    assert,
  }) => {
    const { trainer, classroom } = await createScenario()
    const upcoming = await createSeance(classroom, trainer, {
      startsAt: DateTime.now().plus({ hours: 2 }),
      endsAt: DateTime.now().plus({ hours: 4 }),
    })
    await markRollCallValidated(upcoming, trainer)

    const response = await postQr(client, upcoming.id, trainer)

    response.assertStatus(403)
    assert.equal(await countQrCodes(upcoming.id), 0)
  })

  test('T33 — famille 409 : appel non validé → 409 et aucune ligne', async ({ client, assert }) => {
    const { trainer, seance } = await createScenario(false)

    const response = await postQr(client, seance.id, trainer)

    response.assertStatus(409)
    response.assertBody(ROLL_CALL_NOT_VALIDATED)
    assert.equal(await countQrCodes(seance.id), 0)
  })

  test('T34 — famille 404 : séance inconnue → 404 « Ressource introuvable. »', async ({
    client,
    assert,
  }) => {
    const { trainer } = await createScenario()

    const response = await postQr(client, 999_999, trainer)

    response.assertStatus(404)
    response.assertBody(NOT_FOUND)
    assert.equal(await countQrCodes(999_999), 0)
  })
})

/**
 * Le client Japa ajoute le jeton tout seul : pour tester son absence, on prend
 * le navigateur du socle (vraie session par cookie, vrai serveur).
 */
test.group('POST /api/seances/:id/qr : CSRF', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('T32 — CSRF : POST sans jeton ou avec un faux jeton → 403, aucune ligne', async ({
    assert,
  }) => {
    const { trainer, seance } = await createScenario()
    const browser = new TestBrowser()
    await browser.login(trainer.email, FACTORY_PASSWORD)

    const withoutToken = await browser.post(qrUrl(seance.id), {}, { xsrfToken: null })
    const withFakeToken = await browser.post(qrUrl(seance.id), {}, { xsrfToken: 'faux' })

    assert.equal(withoutToken.status, 403)
    assert.deepEqual(withoutToken.body, INVALID_CSRF)
    assert.equal(withFakeToken.status, 403)
    assert.deepEqual(withFakeToken.body, INVALID_CSRF)
    assert.equal(await countQrCodes(seance.id), 0)
  })
})
