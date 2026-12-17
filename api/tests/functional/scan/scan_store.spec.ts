import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import {
  MINUTE,
  NOT_ENROLLED,
  NOT_MARKED_PRESENT,
  QR_INVALID,
  SECOND,
  alreadySigned,
  createScanScenario,
  currentCodeOf,
  markSigned,
  setRowStatus,
} from '../../unit/scan/scan_fixtures.js'
import { freezeNowAt } from '../../unit/seance_live/roll_call_fixtures.js'
import { isoToMillis, listenToBroadcasts } from '../../unit/seance_live/live_fixtures.js'
import { SIGN_TICKET_KEY, postScan } from './scan_requests.js'

/** Instant (millisecondes) situé `offsetMs` après le début de la fenêtre `t0`. */
function at(t0: number, offsetMs: number) {
  return DateTime.fromMillis(t0 + offsetMs)
}

test.group('POST /api/scan', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => freezeNowAt(Date.now())())

  test('T29 — Nominal : A reçoit 200 { seance, signTicketExpiresAt }, et la session contient son ticket', async ({
    client,
    assert,
  }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    freezeNowAt(now.toMillis())
    const code = await currentCodeOf(seance, now)

    const response = await postScan(client, { seanceId: seance.id, code }, studentA)

    response.assertStatus(200)
    const body = response.body()
    assert.deepEqual(Object.keys(body).sort(), ['seance', 'signTicketExpiresAt'])
    assert.equal(body.seance.id, seance.id)
    assert.equal(
      DateTime.fromISO(body.signTicketExpiresAt).toMillis(),
      now.plus({ minutes: 5 }).toMillis()
    )
    assert.deepEqual(response.session()[SIGN_TICKET_KEY], {
      userId: studentA.id,
      seanceId: seance.id,
      expiresAt: body.signTicketExpiresAt,
    })
  })

  test("T30 — R1 apprenant : un userId dans le corps est ignoré, c'est l'apprenant de la session qui est vérifié", async ({
    client,
    assert,
  }) => {
    const { t0, seance, studentA, studentB } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    freezeNowAt(now.toMillis())
    const code = await currentCodeOf(seance, now)
    await setRowStatus(seance.id, studentB.id, 'ABSENT')

    const asA = await postScan(client, { seanceId: seance.id, code, userId: studentB.id }, studentA)
    const asB = await postScan(client, { seanceId: seance.id, code, userId: studentA.id }, studentB)

    asA.assertStatus(200)
    assert.equal(asA.session()[SIGN_TICKET_KEY].userId, studentA.id)
    asB.assertStatus(403)
    asB.assertBody(NOT_MARKED_PRESENT)
    assert.isUndefined(asB.session()[SIGN_TICKET_KEY])
  })

  test('T31 — Famille 403 (représentant), droits : X, inscrit dans une autre classe, reçoit 403 « non inscrit » et aucun ticket', async ({
    client,
    assert,
  }) => {
    const { t0, seance, studentX } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    freezeNowAt(now.toMillis())
    const code = await currentCodeOf(seance, now)

    const response = await postScan(client, { seanceId: seance.id, code }, studentX)

    response.assertStatus(403)
    response.assertBody(NOT_ENROLLED)
    assert.isUndefined(response.session()[SIGN_TICKET_KEY])
  })

  test('T32 — un nouveau scan réussi remplace le ticket précédent', async ({ client, assert }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const first = at(t0, 5 * SECOND)
    freezeNowAt(first.toMillis())
    const firstResponse = await postScan(
      client,
      { seanceId: seance.id, code: await currentCodeOf(seance, first) },
      studentA
    )
    const oldTicket = firstResponse.session()[SIGN_TICKET_KEY]
    const second = at(t0, 2 * MINUTE)
    freezeNowAt(second.toMillis())

    const response = await postScan(
      client,
      { seanceId: seance.id, code: await currentCodeOf(seance, second) },
      studentA,
      oldTicket
    )

    response.assertStatus(200)
    const newExpiration = DateTime.fromISO(response.session()[SIGN_TICKET_KEY].expiresAt)
    assert.equal(newExpiration.toMillis(), second.plus({ minutes: 5 }).toMillis())
  })

  test('T33 — Famille 422 (représentants) : code faux → { message } ; corps invalide → { errors } ; aucun ticket dans les deux cas', async ({
    client,
    assert,
  }) => {
    const { seance, studentA } = await createScanScenario()

    const wrongCode = await postScan(
      client,
      { seanceId: seance.id, code: 'x'.repeat(16) },
      studentA
    )
    const invalidBody = await postScan(client, { seanceId: 'abc' }, studentA)

    wrongCode.assertStatus(422)
    wrongCode.assertBody(QR_INVALID)
    assert.isUndefined(wrongCode.session()[SIGN_TICKET_KEY])
    invalidBody.assertStatus(422)
    const fields = invalidBody.body().errors.map((error: { field: string }) => error.field)
    assert.sameMembers(fields, ['seanceId', 'code'])
    assert.isUndefined(invalidBody.session()[SIGN_TICKET_KEY])
  })

  test('T34 — Famille 409 (représentant) : rescan après signature → « Vous avez déjà signé cette séance à HH:MM. »', async ({
    client,
    assert,
  }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    freezeNowAt(now.toMillis())
    await markSigned(seance.id, studentA.id, DateTime.fromISO('2026-12-17T09:05:00Z'))

    const response = await postScan(
      client,
      { seanceId: seance.id, code: await currentCodeOf(seance, now) },
      studentA
    )

    response.assertStatus(409)
    response.assertBody(alreadySigned('10:05'))
    assert.isUndefined(response.session()[SIGN_TICKET_KEY])
  })

  test("T38 — R9 apprenant : le 6e scan dans la minute → 429 avec Retry-After ; le compteur d'un autre apprenant n'est pas touché", async ({
    client,
    assert,
  }) => {
    const { t0, seance, studentA, studentB } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    freezeNowAt(now.toMillis())
    const code = await currentCodeOf(seance, now)
    const statuses: number[] = []

    for (let attempt = 0; attempt < 5; attempt++) {
      const refused = await postScan(
        client,
        { seanceId: seance.id, code: 'x'.repeat(16) },
        studentA
      )
      statuses.push(refused.status())
    }
    const blocked = await postScan(client, { seanceId: seance.id, code }, studentA)
    const otherStudent = await postScan(client, { seanceId: seance.id, code }, studentB)

    assert.deepEqual(statuses, [422, 422, 422, 422, 422])
    blocked.assertStatus(429)
    assert.isString(blocked.body().message)
    assert.isNotEmpty(blocked.body().message)
    const retryAfter = Number(blocked.header('retry-after'))
    assert.isTrue(Number.isInteger(retryAfter))
    assert.isAtLeast(retryAfter, 1)
    assert.isAtMost(retryAfter, 60)
    assert.isUndefined(blocked.session()[SIGN_TICKET_KEY])
    otherStudent.assertStatus(200)
  })
})

test.group('POST /api/scan : diffusion', (group) => {
  let listener: ReturnType<typeof listenToBroadcasts>
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => {
    listener = listenToBroadcasts()
    return () => listener.restore()
  })
  group.each.teardown(() => freezeNowAt(Date.now())())

  test("T28 — POST /api/scan d'un apprenant marqué Absent répond 403 et publie un SCAN_REFUSED", async ({
    client,
    assert,
  }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    freezeNowAt(now.toMillis())
    await setRowStatus(seance.id, studentA.id, 'ABSENT')
    const code = await currentCodeOf(seance, now)

    const response = await postScan(client, { seanceId: seance.id, code }, studentA)

    response.assertStatus(403)
    response.assertBody(NOT_MARKED_PRESENT)
    const published = await listener.published()
    assert.lengthOf(published, 1)
    assert.equal(published[0].channel, `seances/${seance.id}`)
    const payload = published[0].payload
    assert.deepEqual(Object.keys(payload).sort(), ['reason', 'refusedAt', 'studentId', 'type'])
    assert.equal(payload.type, 'SCAN_REFUSED')
    assert.equal(payload.studentId, studentA.id)
    assert.equal(payload.reason, 'NOT_MARKED_PRESENT')
    assert.equal(isoToMillis(payload.refusedAt), now.toMillis())
  })
})
