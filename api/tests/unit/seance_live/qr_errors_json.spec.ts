import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import HttpExceptionHandler from '#exceptions/handler'
import {
  QrExpiredException,
  QrNotCreatedException,
  RollCallNotValidatedException,
} from '#services/seance_live/qr_errors'

/** Faux contexte HTTP : garde le statut et le corps que le handler écrit. */
function fakeContext() {
  const sent: { status?: number; body?: unknown } = {}
  const response = {
    status(status: number) {
      sent.status = status
      return response
    },
    send(body: unknown) {
      sent.body = body
      return response
    },
  }
  return { sent, ctx: { response } as unknown as HttpContext }
}

test.group('Erreurs du QR tournant', () => {
  test('T5 — les trois exceptions ont le statut et le message du contrat, rendus en { message }', async ({
    assert,
  }) => {
    const cases = [
      {
        error: new RollCallNotValidatedException(),
        status: 409,
        message: "Validez l'appel avant d'afficher le QR.",
      },
      {
        error: new QrNotCreatedException(),
        status: 404,
        message: "Le QR de cette séance n'a pas encore été affiché.",
      },
      {
        error: new QrExpiredException(),
        status: 409,
        message: "La séance est terminée : le QR n'est plus valide.",
      },
    ]

    for (const { error, status, message } of cases) {
      const { sent, ctx } = fakeContext()
      await new HttpExceptionHandler().handle(error, ctx)

      assert.equal(error.status, status)
      assert.equal(error.message, message)
      assert.equal(sent.status, status)
      assert.deepEqual(sent.body, { message })
    }
  })
})
