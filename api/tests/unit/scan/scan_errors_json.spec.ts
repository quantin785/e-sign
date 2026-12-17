import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import {
  NotEnrolledException,
  NotMarkedPresentException,
  AlreadySignedException,
  QrInvalidException,
  ScanSeanceClosedException,
  SeanceClosedDuringSignException,
  SignTicketInvalidException,
  SignatureNotOpenException,
} from '#services/scan/scan_errors'
import {
  NOT_ENROLLED,
  NOT_MARKED_PRESENT,
  QR_INVALID,
  SEANCE_CLOSED_DURING_SIGN,
  SEANCE_CLOSED_FOR_SCAN,
  SIGNATURE_NOT_OPEN,
  SIGN_TICKET_INVALID,
  alreadySigned,
  renderException,
} from './scan_fixtures.js'

test.group('Erreurs du scan et de la signature', () => {
  test('T5 — les exceptions du scan ont le statut et le message exacts du contrat, rendus en { message }', async ({
    assert,
  }) => {
    const cases = [
      { error: new QrInvalidException(), status: 422, body: QR_INVALID },
      { error: new ScanSeanceClosedException(), status: 409, body: SEANCE_CLOSED_FOR_SCAN },
      { error: new SignatureNotOpenException(), status: 409, body: SIGNATURE_NOT_OPEN },
      { error: new NotEnrolledException(), status: 403, body: NOT_ENROLLED },
      { error: new NotMarkedPresentException(), status: 403, body: NOT_MARKED_PRESENT },
      { error: new SignTicketInvalidException(), status: 403, body: SIGN_TICKET_INVALID },
      {
        error: new SeanceClosedDuringSignException(),
        status: 409,
        body: SEANCE_CLOSED_DURING_SIGN,
      },
    ]

    for (const { error, status, body } of cases) {
      const sent = await renderException(error)

      assert.equal(error.status, status)
      assert.equal(error.message, body.message)
      assert.equal(sent.status, status)
      assert.deepEqual(sent.body, body)
    }
  })

  test("T6 — Étape 5.6 : le message « déjà signé » donne l'heure de Paris au format HH:MM, en hiver comme en été", async ({
    assert,
  }) => {
    const winter = new AlreadySignedException(DateTime.fromISO('2026-12-17T09:05:40Z'))
    const summer = new AlreadySignedException(DateTime.fromISO('2026-07-01T09:05:00Z'))

    const winterSent = await renderException(winter)
    const summerSent = await renderException(summer)

    assert.equal(winterSent.status, 409)
    assert.deepEqual(winterSent.body, alreadySigned('10:05'))
    assert.equal(summerSent.status, 409)
    assert.deepEqual(summerSent.body, alreadySigned('11:05'))
  })
})
