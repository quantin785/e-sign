import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import {
  SIGN_TICKET_TTL_MINUTES,
  createSignTicket,
  isSignTicketValidFor,
} from '#services/scan/sign_ticket'

const NOW = DateTime.fromISO('2026-12-17T09:00:00.000Z')
const EXPIRES_AT = '2026-12-17T09:05:00.000Z'

test.group('Ticket de signature', () => {
  test("T1 — D3 : createSignTicket contient l'apprenant, la séance et une expiration à now + 5 min", async ({
    assert,
  }) => {
    const ticket = createSignTicket(7, 12, NOW)

    assert.deepEqual(ticket, { userId: 7, seanceId: 12, expiresAt: EXPIRES_AT })
    assert.equal(SIGN_TICKET_TTL_MINUTES, 5)
  })

  test("T2 — D3 : un ticket est valide pour le bon apprenant et la bonne séance jusqu'à son expiration incluse", async ({
    assert,
  }) => {
    const ticket = createSignTicket(7, 12, NOW)

    const atCreation = isSignTicketValidFor(ticket, 7, 12, NOW)
    const justBefore = isSignTicketValidFor(ticket, 7, 12, NOW.plus({ minutes: 4, seconds: 59 }))
    const atExpiration = isSignTicketValidFor(ticket, 7, 12, DateTime.fromISO(EXPIRES_AT))

    assert.isTrue(atCreation)
    assert.isTrue(justBefore)
    assert.isTrue(atExpiration)
  })

  test('T3 — R1 apprenant : un ticket est refusé pour un autre apprenant, une autre séance ou après son expiration', async ({
    assert,
  }) => {
    const ticket = createSignTicket(7, 12, NOW)

    const otherStudent = isSignTicketValidFor(ticket, 8, 12, NOW)
    const otherSeance = isSignTicketValidFor(ticket, 7, 13, NOW)
    const expired = isSignTicketValidFor(
      ticket,
      7,
      12,
      DateTime.fromISO(EXPIRES_AT).plus({ milliseconds: 1 })
    )

    assert.isFalse(otherStudent)
    assert.isFalse(otherSeance)
    assert.isFalse(expired)
  })

  test('T4 — une valeur de session inconnue ou mal formée est refusée sans exception', async ({
    assert,
  }) => {
    const malformedValues: unknown[] = [
      undefined,
      null,
      'abc',
      {},
      { userId: '7', seanceId: 12, expiresAt: EXPIRES_AT },
      { userId: 7, seanceId: 12, expiresAt: 'pas une date' },
      { userId: 7, seanceId: 12 },
    ]

    const results = malformedValues.map((value) => isSignTicketValidFor(value, 7, 12, NOW))

    assert.deepEqual(results, [false, false, false, false, false, false, false])
  })
})
