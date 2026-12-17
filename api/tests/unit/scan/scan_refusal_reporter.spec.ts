import { test } from '@japa/runner'
import { SCAN_REFUSAL_REASONS, reportScanRefusal } from '#services/scan/scan_refusal_reporter'
import { UserFactory } from '#database/factories/user_factory'
import { spyOnScanRefusals } from './scan_fixtures.js'

test.group('reportScanRefusal', (group) => {
  let spy: ReturnType<typeof spyOnScanRefusals>
  group.each.setup(() => {
    spy = spyOnScanRefusals()
    return () => spy.restore()
  })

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
})
