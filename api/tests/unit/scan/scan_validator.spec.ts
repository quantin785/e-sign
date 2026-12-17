import { test } from '@japa/runner'
import {
  SCAN_CODE_MAX_LENGTH,
  SEANCE_ID_MAX,
  SIGNATURE_MAX_LENGTH,
  scanValidator,
  signValidator,
} from '#validators/scan/scan_validator'

type ValidationMessage = { field: string; message: string }

/** Les messages par défaut de VineJS sont en anglais : un message français n'en contient aucun mot. */
const ENGLISH_WORDS = /\b(field|must|should|required|invalid|value)\b/i

const PNG_PREFIX = 'data:image/png;base64,'
const VALID_CODE = 'abcDEF_-12345678'

/** Valide le corps et renvoie les erreurs (liste vide si le corps est valide). */
async function messagesOf(
  validator: { validate: (body: unknown) => Promise<unknown> },
  body: unknown
): Promise<ValidationMessage[]> {
  try {
    await validator.validate(body)
  } catch (error: any) {
    return error.messages
  }
  return []
}

test.group('scanValidator', () => {
  test('T25 — accepte { seanceId, code } et retire tout autre champ (dont userId)', async ({
    assert,
  }) => {
    const body = { seanceId: 5, code: VALID_CODE }

    const plain = await scanValidator.validate(body)
    const withUserId = await scanValidator.validate({ ...body, userId: 99 })

    assert.deepEqual(plain, body)
    assert.deepEqual(withUserId, body)
  })

  test('refuse un identifiant de séance trop grand pour la base, en français', async ({
    assert,
  }) => {
    const tooBig = [SEANCE_ID_MAX + 1, 99999999999999999999]

    for (const seanceId of tooBig) {
      const messages = await messagesOf(scanValidator, { seanceId, code: VALID_CODE })

      assert.deepEqual(
        messages.map((message) => message.field),
        ['seanceId']
      )
      assert.notMatch(messages[0].message, ENGLISH_WORDS)
    }
    assert.deepEqual(
      await messagesOf(scanValidator, { seanceId: SEANCE_ID_MAX, code: VALID_CODE }),
      []
    )
  })

  test('T26 — refuse un identifiant ou un code invalide, avec des messages en français', async ({
    assert,
  }) => {
    const badSeanceIds: unknown[] = [undefined, 0, -1, 1.5, 'abc']
    const badCodes: unknown[] = [undefined, '', 'x'.repeat(SCAN_CODE_MAX_LENGTH + 1)]

    for (const seanceId of badSeanceIds) {
      const messages = await messagesOf(scanValidator, { seanceId, code: VALID_CODE })

      assert.deepEqual(
        messages.map((message) => message.field),
        ['seanceId'],
        `seanceId ${String(seanceId)}`
      )
      assert.notMatch(messages[0].message, ENGLISH_WORDS)
    }
    for (const code of badCodes) {
      const messages = await messagesOf(scanValidator, { seanceId: 5, code })

      assert.deepEqual(
        messages.map((message) => message.field),
        ['code'],
        `code ${String(code)}`
      )
      assert.notMatch(messages[0].message, ENGLISH_WORDS)
    }
  })
})

test.group('signValidator', () => {
  test('T27 — ne garde que signature (un userId envoyé est ignoré)', async ({ assert }) => {
    const signature = `${PNG_PREFIX}iVBORw0KGgo=`

    const output = await signValidator.validate({ signature, userId: 99, seanceId: 3 })

    assert.deepEqual(output, { signature })
  })

  test('T28 — D5 : accepte une data URL PNG base64 de SIGNATURE_MAX_LENGTH caractères pile, et refuse le reste', async ({
    assert,
  }) => {
    const exactLength = PNG_PREFIX + 'A'.repeat(SIGNATURE_MAX_LENGTH - PNG_PREFIX.length)
    const tooLong = exactLength + 'A'
    const refused: unknown[] = [
      undefined,
      '',
      '   ',
      'data:image/jpeg;base64,AAAA',
      PNG_PREFIX,
      `${PNG_PREFIX}<script>`,
      tooLong,
    ]

    const output = await signValidator.validate({ signature: exactLength })

    assert.equal(SIGNATURE_MAX_LENGTH, 100 * 1024)
    assert.equal(exactLength.length, SIGNATURE_MAX_LENGTH)
    assert.deepEqual(output, { signature: exactLength })
    for (const signature of refused) {
      const messages = await messagesOf(signValidator, { signature })

      assert.deepEqual(
        messages.map((message) => message.field),
        ['signature'],
        `signature ${String(signature).slice(0, 30)}`
      )
      assert.notMatch(messages[0].message, ENGLISH_WORDS)
    }
  })
})
