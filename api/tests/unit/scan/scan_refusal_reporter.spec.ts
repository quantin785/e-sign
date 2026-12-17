import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { SCAN_REFUSAL_REASONS, reportScanRefusal } from '#services/scan/scan_refusal_reporter'
import { UserFactory } from '#database/factories/user_factory'
import { alignedWindowStart, freezeNowAt } from '../seance_live/roll_call_fixtures.js'
import { isoToMillis, stubBroadcast } from '../seance_live/live_fixtures.js'
import { spyOnScanRefusals } from './scan_fixtures.js'

test.group('reportScanRefusal', (group) => {
  let spy: ReturnType<typeof spyOnScanRefusals>
  let stub: ReturnType<typeof stubBroadcast>
  group.each.setup(() => {
    spy = spyOnScanRefusals()
    return () => spy.restore()
  })
  group.each.setup(() => {
    stub = stubBroadcast()
    return () => stub.restore()
  })
  group.each.teardown(() => freezeNowAt(Date.now())())

  test('T7 — écrit un avertissement qui ne contient que des identifiants et le motif (aucune donnée personnelle)', async ({
    assert,
  }) => {
    const student = await UserFactory.merge({
      id: 4242,
      firstName: 'Prénomsecret',
      lastName: 'Nomsecret',
      email: 'secret@esign.test',
    }).make()

    reportScanRefusal(77, student, SCAN_REFUSAL_REASONS.NOT_MARKED_PRESENT)

    assert.deepEqual(spy.reported(), [
      { seanceId: 77, studentId: 4242, reason: SCAN_REFUSAL_REASONS.NOT_MARKED_PRESENT },
    ])
    assert.lengthOf(spy.rawCalls(), 1)
    const text = JSON.stringify(spy.rawCalls())
    assert.notInclude(text, 'secret@esign.test')
    assert.notInclude(text, 'Prénomsecret')
    assert.notInclude(text, 'Nomsecret')
  })

  const REPORTED_REASONS = [
    SCAN_REFUSAL_REASONS.SEANCE_CLOSED,
    SCAN_REFUSAL_REASONS.SIGNATURE_NOT_OPEN,
    SCAN_REFUSAL_REASONS.NOT_ENROLLED,
    SCAN_REFUSAL_REASONS.NOT_MARKED_PRESENT,
  ]
  REPORTED_REASONS.forEach((reason) => {
    test(`T8 — les motifs 3 à 5 déjà signalés par ESIGN-07 sont aussi diffusés au formateur, en plus du warn (${reason})`, async ({
      assert,
    }) => {
      const student = await UserFactory.merge({ id: 4242 }).make()
      const now = DateTime.fromISO('2026-12-17T09:16:00.000Z')

      reportScanRefusal(77, student, reason, now)

      const events = stub.publishedOn('seances/77')
      assert.lengthOf(stub.published(), 1)
      assert.lengthOf(events, 1)
      assert.equal(events[0].payload.type, 'SCAN_REFUSED')
      assert.equal(events[0].payload.studentId, 4242)
      assert.equal(events[0].payload.reason, reason)
      assert.equal(isoToMillis(events[0].payload.refusedAt), now.toMillis())
      assert.deepEqual(spy.reported(), [{ seanceId: 77, studentId: 4242, reason }])
      assert.lengthOf(spy.rawCalls(), 1)
    })
  })

  test("T9 — sans now explicite, refusedAt est l'heure du serveur", async ({ assert }) => {
    const student = await UserFactory.merge({ id: 4242 }).make()
    const serverNow = alignedWindowStart() + 9_000
    freezeNowAt(serverNow)

    reportScanRefusal(77, student, SCAN_REFUSAL_REASONS.NOT_ENROLLED)

    const events = stub.publishedOn('seances/77')
    assert.lengthOf(events, 1)
    assert.equal(isoToMillis(events[0].payload.refusedAt), serverNow)
  })
})
