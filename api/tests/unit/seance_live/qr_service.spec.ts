import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import QrService, { computeCode, windowIndexAt } from '#services/seance_live/qr_service'
import {
  QrExpiredException,
  QrNotCreatedException,
  RollCallNotValidatedException,
} from '#services/seance_live/qr_errors'
import { SeanceClosedException } from '#services/seance_live/roll_call_errors'
import {
  QR_WINDOW_MS,
  alignedWindowStart,
  captureError,
  countQrCodes,
  createAdmin,
  createClassroom,
  createSeance,
  createTrainer,
  freezeNowAt,
  loadSeance,
  markRollCallValidated,
  readQr,
  truncateAllTables,
} from './roll_call_fixtures.js'

const SECOND = 1000
const QR_DISPLAY_KEYS = [
  'code',
  'expiresAt',
  'rotationSeconds',
  'scanPath',
  'seanceId',
  'secondsRemaining',
]

/** Instant Luxon situé `offsetMs` après le début de la fenêtre alignée `windowStart`. */
function at(windowStart: number, offsetMs: number) {
  return DateTime.fromMillis(windowStart + offsetMs)
}

/** Séance en cours d'un nouveau formateur, sur une nouvelle classe, avec l'appel validé par défaut. */
async function createValidatedSeance(isValidated = true) {
  const trainer = await createTrainer()
  const classroom = await createClassroom()
  const created = await createSeance(classroom, trainer)
  if (isValidated) await markRollCallValidated(created, trainer)
  return { trainer, seance: await loadSeance(created.id) }
}

/** Séance validée avec son QR déjà créé à l'instant donné. */
async function createSeanceWithQr(service: QrService, now: DateTime) {
  const { trainer, seance } = await createValidatedSeance()
  await service.createOrGet(seance.id, trainer, now)
  const row = await readQr(seance.id)
  return { trainer, seance, secret: row.secret as string }
}

function millisOf(databaseDate: Date) {
  return DateTime.fromJSDate(databaseDate).toMillis()
}

test.group('QrService : fonctions pures', () => {
  test('T3 — windowIndexAt : même index dans une fenêtre, nouvel index pile à la borne', ({
    assert,
  }) => {
    const windowStart = alignedWindowStart()
    const index = windowStart / QR_WINDOW_MS

    const results = [0, 29_999, 30_000, -1].map((offset) => windowIndexAt(at(windowStart, offset)))

    assert.deepEqual(results, [index, index, index + 1, index - 1])
  })

  test('T4 — R3 formateur : computeCode est stable dans une fenêtre et change à la suivante', ({
    assert,
  }) => {
    const index = alignedWindowStart() / QR_WINDOW_MS

    const first = computeCode('secret-A', index)
    const again = computeCode('secret-A', index)
    const next = computeCode('secret-A', index + 1)
    const otherSecret = computeCode('secret-B', index)

    assert.equal(first, again)
    assert.lengthOf(new Set([first, next, otherSecret]), 3)
    ;[first, next, otherSecret].forEach((code) => assert.match(code, /^[A-Za-z0-9_-]{16}$/))
  })
})

test.group('QrService.createOrGet', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('T6 — nominal : un seul QR au secret aléatoire de 32 octets, expires_at = ends_at, QrDisplay sans secret', async ({
    assert,
  }) => {
    const windowStart = alignedWindowStart()
    const restoreClock = freezeNowAt(windowStart + 12 * SECOND)
    const { trainer, seance } = await createValidatedSeance()
    const other = await createValidatedSeance()

    const display = await new QrService().createOrGet(seance.id, trainer)
    await new QrService().createOrGet(other.seance.id, other.trainer)
    restoreClock()

    const row = await readQr(seance.id)
    const otherRow = await readQr(other.seance.id)
    const index = windowStart / QR_WINDOW_MS
    assert.equal(await countQrCodes(seance.id), 1)
    assert.lengthOf(Buffer.from(row.secret, 'base64url'), 32)
    assert.equal(millisOf(row.expires_at), seance.endsAt.toMillis())
    assert.equal(row.created_by, trainer.id)
    assert.deepEqual(Object.keys(display).sort(), QR_DISPLAY_KEYS)
    assert.notInclude(JSON.stringify(display), row.secret)
    assert.equal(display.seanceId, seance.id)
    assert.equal(display.code, computeCode(row.secret, index))
    assert.equal(display.scanPath, `/scan?seance=${seance.id}&code=${display.code}`)
    assert.equal(display.rotationSeconds, 30)
    assert.equal(display.secondsRemaining, 18)
    assert.equal(display.expiresAt, seance.endsAt.toISO())
    assert.notEqual(row.secret, otherRow.secret)
  })

  test('T7 — idempotence : un second appel ne crée rien, garde le secret et renvoie le même code', async ({
    assert,
  }) => {
    const windowStart = alignedWindowStart()
    const { trainer, seance } = await createValidatedSeance()
    const admin = await createAdmin()
    const service = new QrService()
    const first = await service.createOrGet(seance.id, trainer, at(windowStart, 2 * SECOND))
    const rowBefore = await readQr(seance.id)

    const second = await service.createOrGet(seance.id, admin, at(windowStart, 20 * SECOND))

    const rowAfter = await readQr(seance.id)
    assert.equal(await countQrCodes(seance.id), 1)
    assert.equal(rowAfter.id, rowBefore.id)
    assert.equal(rowAfter.secret, rowBefore.secret)
    assert.equal(rowAfter.created_by, trainer.id)
    assert.equal(second.code, first.code)
  })

  test('T9 — R3 formateur : appel non validé → RollCallNotValidatedException, aucune ligne', async ({
    assert,
  }) => {
    const trainer = await createTrainer()
    const classroom = await createClassroom()
    const seance = await createSeance(classroom, trainer, { status: 'OPEN' })

    const error = await captureError(() => new QrService().createOrGet(seance.id, trainer))

    assert.instanceOf(error, RollCallNotValidatedException)
    assert.equal(await countQrCodes(seance.id), 0)
  })

  test('T10 — R10 formateur : séance CLOSED → SeanceClosedException, testé avant l’appel non validé', async ({
    assert,
  }) => {
    const closedAt = DateTime.now()
    const trainer = await createTrainer()
    const otherTrainer = await createTrainer()
    const classroom = await createClassroom()
    const validated = await createSeance(classroom, trainer, {
      status: 'CLOSED',
      closedAt,
      rollCallValidatedAt: closedAt,
    })
    const notValidated = await createSeance(classroom, otherTrainer, {
      status: 'CLOSED',
      closedAt,
    })

    const validatedError = await captureError(() =>
      new QrService().createOrGet(validated.id, trainer)
    )
    const notValidatedError = await captureError(() =>
      new QrService().createOrGet(notValidated.id, otherTrainer)
    )

    assert.instanceOf(validatedError, SeanceClosedException)
    assert.instanceOf(notValidatedError, SeanceClosedException)
    assert.equal(await countQrCodes(validated.id), 0)
    assert.equal(await countQrCodes(notValidated.id), 0)
  })

  test('T11 — séance terminée : now > ends_at → QrExpiredException, aucune ligne ; pile à ends_at, la création réussit', async ({
    assert,
  }) => {
    const { trainer, seance } = await createValidatedSeance()
    const service = new QrService()

    const error = await captureError(() =>
      service.createOrGet(seance.id, trainer, seance.endsAt.plus({ milliseconds: 1 }))
    )
    const countAfterRefusal = await countQrCodes(seance.id)
    await service.createOrGet(seance.id, trainer, seance.endsAt)

    assert.instanceOf(error, QrExpiredException)
    assert.equal(countAfterRefusal, 0)
    assert.equal(await countQrCodes(seance.id), 1)
  })
})

test.group('QrService.createOrGet : concurrence', (group) => {
  // Pas de transaction globale : les verrous ne jouent qu'avec de vraies connexions.
  group.each.setup(truncateAllTables)
  group.each.teardown(truncateAllTables)
  group.each.timeout(20_000)

  test('T8 — deux créations simultanées donnent un seul QR et le même code', async ({ assert }) => {
    const ATTEMPTS = 5
    const service = new QrService()

    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const { trainer, seance } = await createValidatedSeance()

      const [first, second] = await Promise.all([
        service.createOrGet(seance.id, trainer),
        service.createOrGet(seance.id, trainer),
      ])

      assert.equal(await countQrCodes(seance.id), 1)
      assert.equal(first.code, second.code)
    }
  })
})

test.group('QrService.getCurrentCode', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('T12 — secondsRemaining est calculé par le serveur et reste entre 1 et rotationSeconds', async ({
    assert,
  }) => {
    const windowStart = alignedWindowStart()
    const service = new QrService()
    const { seance } = await createSeanceWithQr(service, at(windowStart, 0))

    const offsets = [0, 12 * SECOND, 29 * SECOND, 29_999]
    const remaining: number[] = []
    for (const offset of offsets) {
      const display = await service.getCurrentCode(seance, at(windowStart, offset))
      remaining.push(display.secondsRemaining)
    }

    assert.deepEqual(remaining, [30, 18, 1, 1])
  })

  test('T13 — R3 formateur : même code dans la fenêtre, autre code à la suivante, sans écriture', async ({
    assert,
  }) => {
    const windowStart = alignedWindowStart()
    const service = new QrService()
    const { trainer, seance } = await createValidatedSeance()
    const created = await service.createOrGet(seance.id, trainer, at(windowStart, SECOND))
    const rowBefore = await readQr(seance.id)

    const early = await service.getCurrentCode(seance, at(windowStart, SECOND))
    const late = await service.getCurrentCode(seance, at(windowStart, 29 * SECOND))
    const nextWindow = await service.getCurrentCode(seance, at(windowStart, 30 * SECOND))

    const rowAfter = await readQr(seance.id)
    assert.equal(early.code, created.code)
    assert.equal(late.code, created.code)
    assert.notEqual(nextWindow.code, created.code)
    assert.equal(await countQrCodes(seance.id), 1)
    assert.equal(rowAfter.secret, rowBefore.secret)
    assert.equal(rowAfter.updated_at?.getTime(), rowBefore.updated_at?.getTime())
  })

  test('T14 — aucun QR pour la séance → QrNotCreatedException, et rien n’est créé', async ({
    assert,
  }) => {
    const { seance } = await createValidatedSeance()

    const error = await captureError(() => new QrService().getCurrentCode(seance))

    assert.instanceOf(error, QrNotCreatedException)
    assert.equal(await countQrCodes(seance.id), 0)
  })

  test('T15 — séance CLOSED → SeanceClosedException ; séance terminée → QrExpiredException', async ({
    assert,
  }) => {
    const service = new QrService()
    const closedCase = await createSeanceWithQr(service, DateTime.now())
    const expiredCase = await createSeanceWithQr(service, DateTime.now())
    const closedSeance = await loadSeance(closedCase.seance.id)
    closedSeance.status = 'CLOSED'
    closedSeance.closedAt = DateTime.now()
    await closedSeance.save()
    const rowBefore = await readQr(closedCase.seance.id)

    const closedError = await captureError(() => service.getCurrentCode(closedSeance))
    const expiredError = await captureError(() =>
      service.getCurrentCode(expiredCase.seance, expiredCase.seance.endsAt.plus({ seconds: 1 }))
    )

    const rowAfter = await readQr(closedCase.seance.id)
    assert.instanceOf(closedError, SeanceClosedException)
    assert.instanceOf(expiredError, QrExpiredException)
    assert.equal(rowAfter.secret, rowBefore.secret)
    assert.equal(rowAfter.updated_at?.getTime(), rowBefore.updated_at?.getTime())
  })
})

test.group('QrService.verifyCode', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('T16 — accepte le code de la fenêtre courante et celui de la précédente', async ({
    assert,
  }) => {
    const windowStart = alignedWindowStart()
    const index = windowStart / QR_WINDOW_MS
    const service = new QrService()
    const { seance, secret } = await createSeanceWithQr(service, at(windowStart, 0))
    const currentCode = computeCode(secret, index)
    const previousCode = computeCode(secret, index - 1)

    const current = await service.verifyCode(seance.id, currentCode, at(windowStart, 5 * SECOND))
    const previous = await service.verifyCode(seance.id, previousCode, at(windowStart, 5 * SECOND))
    const justRotated = await service.verifyCode(
      seance.id,
      currentCode,
      at(windowStart, 30 * SECOND)
    )

    assert.isTrue(current)
    assert.isTrue(previous)
    assert.isTrue(justRotated)
  })

  test('T17 — refuse le code d’il y a deux fenêtres et celui d’une fenêtre future', async ({
    assert,
  }) => {
    const windowStart = alignedWindowStart()
    const index = windowStart / QR_WINDOW_MS
    const service = new QrService()
    const { seance, secret } = await createSeanceWithQr(service, at(windowStart, 0))
    const now = at(windowStart, 5 * SECOND)

    const twoWindowsAgo = await service.verifyCode(seance.id, computeCode(secret, index - 2), now)
    const future = await service.verifyCode(seance.id, computeCode(secret, index + 1), now)
    const tooLate = await service.verifyCode(
      seance.id,
      computeCode(secret, index),
      at(windowStart, 60 * SECOND)
    )

    assert.isFalse(twoWindowsAgo)
    assert.isFalse(future)
    assert.isFalse(tooLate)
  })

  test('T18 — refuse un code valide d’une autre séance', async ({ assert }) => {
    const windowStart = alignedWindowStart()
    const index = windowStart / QR_WINDOW_MS
    const service = new QrService()
    const first = await createSeanceWithQr(service, at(windowStart, 0))
    const second = await createSeanceWithQr(service, at(windowStart, 0))
    const codeOfSecond = computeCode(second.secret, index)

    const result = await service.verifyCode(first.seance.id, codeOfSecond, at(windowStart, SECOND))

    assert.isFalse(result)
  })

  test('T19 — refuse une chaîne vide, trop courte, trop longue ou de mauvaise longueur en octets, sans exception', async ({
    assert,
  }) => {
    const windowStart = alignedWindowStart()
    const index = windowStart / QR_WINDOW_MS
    const service = new QrService()
    const { seance, secret } = await createSeanceWithQr(service, at(windowStart, 0))
    const code = computeCode(secret, index)
    // 16 caractères mais 17 octets : ferait lever timingSafeEqual.
    const accentedCode = 'é' + 'A'.repeat(15)
    const values = ['', code.slice(0, -1), `${code}A`, accentedCode]

    const results: boolean[] = []
    for (const value of values) {
      results.push(await service.verifyCode(seance.id, value, at(windowStart, SECOND)))
    }

    assert.deepEqual(results, [false, false, false, false])
  })

  test('T20 — refuse après expires_at, sans QR ou séance inconnue ; ne vérifie pas le statut de la séance', async ({
    assert,
  }) => {
    const windowStart = alignedWindowStart()
    const index = windowStart / QR_WINDOW_MS
    const service = new QrService()
    const { seance, secret } = await createSeanceWithQr(service, at(windowStart, 0))
    const withoutQr = await createValidatedSeance()
    const currentCode = computeCode(secret, index)

    const afterExpiry = await service.verifyCode(
      seance.id,
      computeCode(secret, windowIndexAt(seance.endsAt.plus({ seconds: 1 }))),
      seance.endsAt.plus({ seconds: 1 })
    )
    const noQr = await service.verifyCode(withoutQr.seance.id, 'x'.repeat(16))
    const unknown = await service.verifyCode(999_999, currentCode)
    const closedSeance = await loadSeance(seance.id)
    closedSeance.status = 'CLOSED'
    closedSeance.closedAt = DateTime.now()
    await closedSeance.save()
    const onClosedSeance = await service.verifyCode(seance.id, currentCode, at(windowStart, SECOND))

    assert.isFalse(afterExpiry)
    assert.isFalse(noQr)
    assert.isFalse(unknown)
    assert.isTrue(onClosedSeance)
  })
})
