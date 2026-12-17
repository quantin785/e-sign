import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { FACTORY_PASSWORD } from '#database/factories/user_factory'
import { ACCESS_DENIED, INVALID_CSRF, NOT_LOGGED_IN } from '../socle/auth_requests.js'
import { TestBrowser } from '../socle/test_browser.js'
import { freezeNowAt } from '../../unit/seance_live/roll_call_fixtures.js'
import {
  SECOND,
  SIGNATURE,
  createScanScenario,
  currentCodeOf,
  readRow,
  signedAtOf,
  ticketFor,
} from '../../unit/scan/scan_fixtures.js'
import { SCAN_URL, SIGN_TICKET_KEY, postScan, postSign, signUrl } from './scan_requests.js'

test.group('Scan et signature : droits et CSRF', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => freezeNowAt(Date.now())())

  test("T35 — FORMATEUR (F1, propriétaire de S1) et ADMIN reçoivent 403 « Accès refusé. » sur les deux routes, et rien n'est écrit", async ({
    client,
    assert,
  }) => {
    const { t0, seance, trainer, admin, studentA } = await createScanScenario()
    const now = DateTime.fromMillis(t0 + 5 * SECOND)
    freezeNowAt(now.toMillis())
    const code = await currentCodeOf(seance, now)

    for (const user of [trainer, admin]) {
      const scan = await postScan(client, { seanceId: seance.id, code }, user)
      const sign = await postSign(
        client,
        seance.id,
        { signature: SIGNATURE },
        user,
        ticketFor(user, seance, now)
      )

      scan.assertStatus(403)
      scan.assertBody(ACCESS_DENIED)
      assert.isUndefined(scan.session()[SIGN_TICKET_KEY])
      sign.assertStatus(403)
      sign.assertBody(ACCESS_DENIED)
    }
    assert.isNull(await signedAtOf(seance.id, studentA.id))
  })

  test('T36 — non connecté : 401 « Vous devez être connecté. » sur les deux routes', async ({
    client,
    assert,
  }) => {
    const { seance, studentA } = await createScanScenario()

    const scan = await postScan(client, { seanceId: seance.id, code: 'x'.repeat(16) })
    const sign = await postSign(client, seance.id, { signature: SIGNATURE })

    scan.assertStatus(401)
    scan.assertBody(NOT_LOGGED_IN)
    sign.assertStatus(401)
    sign.assertBody(NOT_LOGGED_IN)
    assert.isNull(await signedAtOf(seance.id, studentA.id))
  })

  test('T37 — CSRF : sans jeton ou avec un faux jeton → 403 « Jeton de sécurité invalide. Rechargez la page. » sur les deux routes', async ({
    assert,
  }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const now = DateTime.fromMillis(t0 + 5 * SECOND)
    freezeNowAt(now.toMillis())
    const code = await currentCodeOf(seance, now)
    const browser = new TestBrowser()
    await browser.login(studentA.email, FACTORY_PASSWORD)
    const scanBody = { seanceId: seance.id, code }
    const signBody = { signature: SIGNATURE }

    // Un vrai scan met un ticket valide dans la session du navigateur.
    const goodScan = await browser.post(SCAN_URL, scanBody)
    const scanWithoutToken = await browser.post(SCAN_URL, scanBody, { xsrfToken: null })
    const scanWithFakeToken = await browser.post(SCAN_URL, scanBody, { xsrfToken: 'faux' })
    const signWithoutToken = await browser.post(signUrl(seance.id), signBody, { xsrfToken: null })
    const signWithFakeToken = await browser.post(signUrl(seance.id), signBody, {
      xsrfToken: 'faux',
    })
    const rowAfterRefusals = await readRow(seance.id, studentA.id)
    const goodSign = await browser.post(signUrl(seance.id), signBody)

    assert.equal(goodScan.status, 200)
    for (const refused of [
      scanWithoutToken,
      scanWithFakeToken,
      signWithoutToken,
      signWithFakeToken,
    ]) {
      assert.equal(refused.status, 403)
      assert.deepEqual(refused.body, INVALID_CSRF)
    }
    assert.isNull(rowAfterRefusals.signed_at)
    // Le ticket du vrai scan n'a pas été touché par les refus : la vraie signature passe.
    assert.equal(goodSign.status, 200)
  })
})
