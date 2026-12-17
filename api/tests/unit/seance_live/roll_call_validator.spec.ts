import { test } from '@japa/runner'
import { rollCallValidator } from '#validators/seance_live/roll_call_validator'

type ValidationMessage = { field: string; message: string }

/**
 * Valide le corps et renvoie les erreurs de validation (liste vide si le corps est valide).
 */
async function validationMessages(body: unknown): Promise<ValidationMessage[]> {
  try {
    await rollCallValidator.validate(body)
  } catch (error: any) {
    return error.messages
  }
  return []
}

/** Liste de `count` lignes avec des `studentId` tous différents. */
function entriesOfLength(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    studentId: index + 1,
    status: 'PRESENT',
  }))
}

test.group('rollCallValidator', () => {
  test('T1 — accepte un corps valide et les quatre statuts', async ({ assert }) => {
    const body = {
      entries: [
        { studentId: 3, status: 'PRESENT' },
        { studentId: 4, status: 'EXCUSED' },
        { studentId: 5, status: 'LATE' },
        { studentId: 6, status: 'ABSENT' },
      ],
    }

    const output = await rollCallValidator.validate(body)

    assert.deepEqual(output, body)
  })

  test('T2 — R7 formateur : refuse un status hors énumération, absent, en minuscules ou null', async ({
    assert,
  }) => {
    const invalidStatuses: unknown[] = ['PRESENTT', 'present', '', null, undefined, 1]

    const results = []
    for (const status of invalidStatuses) {
      const messages = await validationMessages({ entries: [{ studentId: 3, status }] })
      results.push(messages.map((message) => message.field))
    }

    assert.deepEqual(
      results,
      invalidStatuses.map(() => ['entries.0.status'])
    )
  })

  test('T3 — refuse un studentId absent, non numérique, décimal, nul ou négatif', async ({
    assert,
  }) => {
    const invalidIds: unknown[] = [undefined, 'abc', 1.5, 0, -2, null]

    const results = []
    for (const studentId of invalidIds) {
      const messages = await validationMessages({ entries: [{ studentId, status: 'PRESENT' }] })
      results.push(messages.map((message) => message.field))
    }

    assert.deepEqual(
      results,
      invalidIds.map(() => ['entries.0.studentId'])
    )
  })

  test('T4 — refuse entries absent, null, non-liste ou vide, avec un message français', async ({
    assert,
  }) => {
    const invalidBodies = [{}, { entries: null }, { entries: 'x' }, { entries: [] }]

    const results = []
    for (const body of invalidBodies) {
      results.push(await validationMessages(body))
    }

    results.forEach((messages) => {
      assert.lengthOf(messages, 1)
      assert.equal(messages[0].field, 'entries')
      assert.notMatch(messages[0].message, /caractères/i)
    })
  })

  test('T5 — refuse un studentId en double dans la liste', async ({ assert }) => {
    const body = {
      entries: [
        { studentId: 3, status: 'PRESENT' },
        { studentId: 3, status: 'ABSENT' },
      ],
    }

    const messages = await validationMessages(body)

    assert.isAbove(messages.length, 0)
    assert.match(messages[0].message, /apprenant.*double|double.*apprenant/i)
  })

  test('T6 — limite haute : 200 lignes acceptées, 201 refusées', async ({ assert }) => {
    const messagesFor200 = await validationMessages({ entries: entriesOfLength(200) })
    const messagesFor201 = await validationMessages({ entries: entriesOfLength(201) })

    assert.deepEqual(messagesFor200, [])
    assert.lengthOf(messagesFor201, 1)
    assert.equal(messagesFor201[0].field, 'entries')
    assert.match(messagesFor201[0].message, /ligne/i)
  })

  test('T7 — R1 formateur : les champs en trop (userId, trainerId, rollCallValidatedBy…) ne ressortent pas', async ({
    assert,
  }) => {
    const body = {
      userId: 9,
      trainerId: 9,
      rollCallValidatedBy: 9,
      enteredBy: 9,
      finalStatus: 'PRESENT',
      entries: [
        { studentId: 3, status: 'PRESENT', userId: 9, enteredBy: 9, finalStatus: 'ABSENT' },
      ],
    }

    const output = await rollCallValidator.validate(body)

    assert.deepEqual(output, { entries: [{ studentId: 3, status: 'PRESENT' }] })
  })

  test('T8 — les messages d’erreur sont en français et propres au ticket', async ({ assert }) => {
    const invalidStatus = { entries: [{ studentId: 3, status: 'PRESENTT' }] }
    const duplicate = {
      entries: [
        { studentId: 3, status: 'PRESENT' },
        { studentId: 3, status: 'LATE' },
      ],
    }
    const tooLong = { entries: entriesOfLength(201) }
    const empty = { entries: [] }
    const decimalStudentId = { entries: [{ studentId: 1.5, status: 'PRESENT' }] }
    const negativeStudentId = { entries: [{ studentId: -3, status: 'PRESENT' }] }

    const messages = [
      ...(await validationMessages(invalidStatus)),
      ...(await validationMessages(duplicate)),
      ...(await validationMessages(tooLong)),
      ...(await validationMessages(empty)),
      ...(await validationMessages(decimalStudentId)),
      ...(await validationMessages(negativeStudentId)),
    ]

    assert.lengthOf(messages, 6)
    messages.forEach(({ message }) => {
      assert.notMatch(message, /caractères/i)
      assert.notMatch(message, /\b(must|required|field|invalid|should|array|item)\b/i)
    })
  })
})
