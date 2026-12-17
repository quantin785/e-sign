import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type { ApiClient } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import type User from '#models/user'
import { SIGNATURE_MAX_LENGTH } from '#validators/scan/scan_validator'
import { freezeNowAt } from '../../unit/seance_live/roll_call_fixtures.js'
import { isoToMillis, listenToBroadcasts } from '../../unit/seance_live/live_fixtures.js'
import {
  MINUTE,
  NOT_ENROLLED,
  OTHER_SIGNATURE,
  SECOND,
  SEANCE_CLOSED_DURING_SIGN,
  SIGNATURE,
  SIGN_TICKET_INVALID,
  alreadySigned,
  closeSeanceInDatabase,
  createScanScenario,
  currentCodeOf,
  readRow,
  signatureOf,
  signedAtOf,
  snapshotTables,
  ticketFor,
} from '../../unit/scan/scan_fixtures.js'
import { SIGN_TICKET_KEY, postScan, postSign } from './scan_requests.js'

type Scenario = Awaited<ReturnType<typeof createScanScenario>>

/** Instant situé `offsetMs` après le début de la fenêtre `t0` (l'horloge du serveur est figée dessus). */
function freezeAt(t0: number, offsetMs: number) {
  const now = DateTime.fromMillis(t0 + offsetMs)
  freezeNowAt(now.toMillis())
  return now
}

/** Vrai scan par la route : renvoie le ticket que le serveur a mis en session. */
async function scanAs(client: ApiClient, scenario: Scenario, student: User, now: DateTime) {
  const code = await currentCodeOf(scenario.seance, now)
  const response = await postScan(client, { seanceId: scenario.seance.id, code }, student)
  response.assertStatus(200)
  return response.session()[SIGN_TICKET_KEY]
}

test.group('POST /api/seances/:id/sign', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => freezeNowAt(Date.now())())

  test('T39 — Nominal de bout en bout : scan puis signature ; userId du corps ignoré ; IP, user agent et ticket consommé', async ({
    client,
    assert,
  }) => {
    const scenario = await createScanScenario()
    const { t0, seance, studentA, studentB } = scenario
    const ticket = await scanAs(client, scenario, studentA, freezeAt(t0, 5 * SECOND))
    const signedAt = freezeAt(t0, 20 * SECOND)

    const response = await postSign(
      client,
      seance.id,
      { signature: SIGNATURE, userId: studentB.id },
      studentA,
      ticket
    ).header('User-Agent', 'Mozilla/5.0 Test')

    response.assertStatus(200)
    const body = response.body()
    assert.deepEqual(Object.keys(body).sort(), ['emargement', 'seance'])
    assert.equal(DateTime.fromISO(body.emargement.signedAt).toMillis(), signedAt.toMillis())
    const rowA = await readRow(seance.id, studentA.id)
    assert.equal(rowA.method, 'QR')
    assert.match(rowA.ip_address, /127\.0\.0\.1|::1/)
    assert.equal(rowA.user_agent, 'Mozilla/5.0 Test')
    assert.isNull(await signedAtOf(seance.id, studentB.id))
    assert.isUndefined(response.session()[SIGN_TICKET_KEY])
  })

  test("T40 — Données personnelles : la réponse ne contient ni la signature, ni l'IP, ni le user agent", async ({
    client,
    assert,
  }) => {
    const scenario = await createScanScenario()
    const { t0, seance, studentA } = scenario
    const recognizable = 'data:image/png;base64,SIGNATURErecognizable0123'
    const ticket = await scanAs(client, scenario, studentA, freezeAt(t0, 5 * SECOND))
    freezeAt(t0, 20 * SECOND)

    const response = await postSign(
      client,
      seance.id,
      { signature: recognizable },
      studentA,
      ticket
    ).header('User-Agent', 'Mozilla/5.0 Test')

    response.assertStatus(200)
    const text = JSON.stringify(response.body())
    const { ip_address: ipAddress } = await readRow(seance.id, studentA.id)
    assert.notInclude(text, recognizable)
    assert.notInclude(text, ipAddress)
    assert.notInclude(text, 'Mozilla/5.0 Test')
    for (const key of ['signature', 'ipAddress', 'userAgent']) {
      assert.notInclude(text, `"${key}"`)
    }
  })

  test('T41 — D3 : sans ticket en session → 403 « Votre autorisation de signer a expiré. Rescannez le QR. », rien écrit', async ({
    client,
    assert,
  }) => {
    const { seance, studentA } = await createScanScenario()

    const response = await postSign(client, seance.id, { signature: SIGNATURE }, studentA)

    response.assertStatus(403)
    response.assertBody(SIGN_TICKET_INVALID)
    assert.isNull(await signedAtOf(seance.id, studentA.id))
  })

  test('T42 — R1 apprenant (téléphone partagé) : un ticket au nom de A, présenté par B connecté, est refusé et consommé', async ({
    client,
    assert,
  }) => {
    const { t0, seance, studentA, studentB } = await createScanScenario()
    const now = freezeAt(t0, 5 * SECOND)

    const response = await postSign(
      client,
      seance.id,
      { signature: SIGNATURE },
      studentB,
      ticketFor(studentA, seance, now)
    )

    response.assertStatus(403)
    response.assertBody(SIGN_TICKET_INVALID)
    assert.isNull(await signedAtOf(seance.id, studentA.id))
    assert.isNull(await signedAtOf(seance.id, studentB.id))
    assert.isUndefined(response.session()[SIGN_TICKET_KEY])
  })

  test("T43 — Ticket d'une autre séance, ou expiré à 5 min avec l'heure figée → 403 S1", async ({
    client,
    assert,
  }) => {
    const scenario = await createScanScenario()
    const { t0, seance, otherSeance, studentA } = scenario
    const now = freezeAt(t0, 5 * SECOND)
    const ticketOfOtherSeance = ticketFor(studentA, otherSeance, now)
    const ticketToExpire = await scanAs(client, scenario, studentA, freezeAt(t0, 0))
    freezeAt(t0, 5 * MINUTE + SECOND)

    const otherSeanceResponse = await postSign(
      client,
      seance.id,
      { signature: SIGNATURE },
      studentA,
      ticketOfOtherSeance
    )
    const expiredResponse = await postSign(
      client,
      seance.id,
      { signature: SIGNATURE },
      studentA,
      ticketToExpire
    )

    otherSeanceResponse.assertStatus(403)
    otherSeanceResponse.assertBody(SIGN_TICKET_INVALID)
    expiredResponse.assertStatus(403)
    expiredResponse.assertBody(SIGN_TICKET_INVALID)
    assert.isNull(await signedAtOf(seance.id, studentA.id))
  })

  test('T44 — D5 : signature trop longue ou au mauvais format → 422 { errors } sur signature, ticket gardé ; une signature correcte passe ensuite sans rescanner', async ({
    client,
    assert,
  }) => {
    const scenario = await createScanScenario()
    const { t0, seance, studentA } = scenario
    const ticket = await scanAs(client, scenario, studentA, freezeAt(t0, 5 * SECOND))
    const tooLong = 'data:image/png;base64,' + 'A'.repeat(SIGNATURE_MAX_LENGTH)
    const wrongFormat = 'data:image/jpeg;base64,AAAA'

    const tooLongResponse = await postSign(
      client,
      seance.id,
      { signature: tooLong },
      studentA,
      ticket
    )
    const wrongFormatResponse = await postSign(
      client,
      seance.id,
      { signature: wrongFormat },
      studentA,
      tooLongResponse.session()[SIGN_TICKET_KEY]
    )
    const keptTicket = wrongFormatResponse.session()[SIGN_TICKET_KEY]
    const retry = await postSign(client, seance.id, { signature: SIGNATURE }, studentA, keptTicket)

    for (const refused of [tooLongResponse, wrongFormatResponse]) {
      refused.assertStatus(422)
      assert.equal(refused.body().errors[0].field, 'signature')
    }
    assert.deepEqual(tooLongResponse.session()[SIGN_TICKET_KEY], ticket)
    assert.deepEqual(keptTicket, ticket)
    retry.assertStatus(200)
  })

  test('T45 — Parcours 17 : séance clôturée après le scan → 409 avec le message dédié, ticket consommé', async ({
    client,
    assert,
  }) => {
    const scenario = await createScanScenario()
    const { t0, seance, studentA } = scenario
    const ticket = await scanAs(client, scenario, studentA, freezeAt(t0, 5 * SECOND))
    await closeSeanceInDatabase(seance.id, DateTime.fromMillis(t0 + 10 * SECOND))

    const response = await postSign(client, seance.id, { signature: SIGNATURE }, studentA, ticket)

    response.assertStatus(409)
    response.assertBody(SEANCE_CLOSED_DURING_SIGN)
    assert.isNull(await signedAtOf(seance.id, studentA.id))
    assert.isUndefined(response.session()[SIGN_TICKET_KEY])
  })

  test('T46 — R4 apprenant : X (autre classe), même avec un ticket à son nom pour S1 en session, est refusé à la signature', async ({
    client,
    assert,
  }) => {
    const { t0, seance, studentX } = await createScanScenario()
    const now = freezeAt(t0, 5 * SECOND)
    const before = await snapshotTables()

    const response = await postSign(
      client,
      seance.id,
      { signature: SIGNATURE },
      studentX,
      ticketFor(studentX, seance, now)
    )

    response.assertStatus(403)
    response.assertBody(NOT_ENROLLED)
    assert.deepEqual(await snapshotTables(), before)
  })

  test('T47 — Seconde signature par la route : 409 « déjà signé », première signature intacte', async ({
    client,
    assert,
  }) => {
    const scenario = await createScanScenario()
    const { t0, seance, studentA } = scenario
    const ticket = await scanAs(client, scenario, studentA, freezeAt(t0, 5 * SECOND))
    const signedAt = freezeAt(t0, 20 * SECOND)
    const first = await postSign(client, seance.id, { signature: SIGNATURE }, studentA, ticket)
    const secondTicket = ticketFor(studentA, seance, signedAt)

    const second = await postSign(
      client,
      seance.id,
      { signature: OTHER_SIGNATURE },
      studentA,
      secondTicket
    )

    first.assertStatus(200)
    second.assertStatus(409)
    second.assertBody(alreadySigned(signedAt.setZone('Europe/Paris').toFormat('HH:mm')))
    assert.equal(await signatureOf(seance.id, studentA.id), SIGNATURE)
  })

  test('T48 — Limiteur de la signature : la 11e requête dans la minute → 429, par apprenant', async ({
    client,
    assert,
  }) => {
    const { seance, studentA, studentB } = await createScanScenario()
    const statuses: number[] = []

    for (let attempt = 0; attempt < 10; attempt++) {
      const response = await postSign(client, seance.id, { signature: SIGNATURE }, studentA)
      statuses.push(response.status())
    }
    const blocked = await postSign(client, seance.id, { signature: SIGNATURE }, studentA)
    const otherStudent = await postSign(client, seance.id, { signature: SIGNATURE }, studentB)

    assert.deepEqual(statuses, [403, 403, 403, 403, 403, 403, 403, 403, 403, 403])
    blocked.assertStatus(429)
    assert.isTrue(Number.isInteger(Number(blocked.header('retry-after'))))
    otherStudent.assertStatus(403)
  })
})

test.group('POST /api/seances/:id/sign : diffusion', (group) => {
  let listener: ReturnType<typeof listenToBroadcasts>
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => {
    listener = listenToBroadcasts()
    return () => listener.restore()
  })
  group.each.teardown(() => freezeNowAt(Date.now())())

  test('T27 — POST /api/seances/:id/sign publie un SIGNED sans changer la réponse', async ({
    client,
    assert,
  }) => {
    const scenario = await createScanScenario()
    const { t0, seance, studentA } = scenario
    const ticket = await scanAs(client, scenario, studentA, freezeAt(t0, 5 * SECOND))
    const signedAt = freezeAt(t0, 20 * SECOND)

    const response = await postSign(client, seance.id, { signature: SIGNATURE }, studentA, ticket)

    response.assertStatus(200)
    assert.deepEqual(Object.keys(response.body()).sort(), ['emargement', 'seance'])
    const published = await listener.published()
    assert.lengthOf(published, 1)
    assert.equal(published[0].channel, `seances/${seance.id}`)
    const payload = published[0].payload
    assert.deepEqual(Object.keys(payload).sort(), ['method', 'signedAt', 'studentId', 'type'])
    assert.equal(payload.type, 'SIGNED')
    assert.equal(payload.studentId, studentA.id)
    assert.equal(payload.method, 'QR')
    assert.equal(isoToMillis(payload.signedAt), signedAt.toMillis())
    const text = JSON.stringify(payload)
    assert.notInclude(text, SIGNATURE)
    assert.notInclude(text, 'Mozilla')
    assert.notInclude(text, '127.0.0.1')
  })
})
