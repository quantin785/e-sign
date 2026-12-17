import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import { computeCode, windowIndexAt } from '#services/seance_live/qr_service'
import ScanService from '#services/scan/scan_service'
import {
  AlreadySignedException,
  NotEnrolledException,
  NotMarkedPresentException,
  QrInvalidException,
  ScanSeanceClosedException,
  SeanceClosedDuringSignException,
  SignTicketInvalidException,
  SignatureNotOpenException,
} from '#services/scan/scan_errors'
import { SCAN_REFUSAL_REASONS } from '#services/scan/scan_refusal_reporter'
import { SIGN_TICKET_TTL_MINUTES } from '#services/scan/sign_ticket'
import db from '@adonisjs/lucid/services/db'
import type Classroom from '#models/classroom'
import type Seance from '#models/seance'
import type User from '#models/user'
import {
  captureError,
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  freezeNowAt,
  markRollCallValidated,
  markStudents,
  truncateAllTables,
} from '../seance_live/roll_call_fixtures.js'
import {
  restoreBroadcast,
  restoreLogError,
  isoToMillis,
  spyOnLogError,
  stubBroadcast,
  stubBroadcastThatThrows,
} from '../seance_live/live_fixtures.js'
import {
  CLIENT,
  MINUTE,
  OTHER_SIGNATURE,
  SECOND,
  SIGNATURE,
  closeSeanceInDatabase,
  createScanScenario,
  createSeanceWithQr,
  createStudentWithoutEnrollment,
  currentCodeOf,
  insertQr,
  markSigned,
  previousCodeOf,
  readRow,
  secretOf,
  signedAtOf,
  setEnrollmentStatus,
  setRowStatus,
  snapshotTables,
  spyOnScanRefusals,
  ticketFor,
} from './scan_fixtures.js'

const service = new ScanService()
const WRONG_CODE = 'x'.repeat(16)

/** Instant Luxon situé `offsetMs` après le début de la fenêtre `t0`. */
function at(t0: number, offsetMs: number) {
  return DateTime.fromMillis(t0 + offsetMs)
}

/** Heure de Paris (`HH:MM`) d'un instant, comme dans le message « déjà signé ». */
function parisTime(instant: DateTime) {
  return instant.setZone('Europe/Paris').toFormat('HH:mm')
}

test.group('ScanService.scan', (group) => {
  let spy: ReturnType<typeof spyOnScanRefusals>
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    spy = spyOnScanRefusals()
    return () => spy.restore()
  })

  test("T8 — le scan n'écrit rien en base, même réussi", async ({ assert }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    const before = await snapshotTables()

    await service.scan(studentA, seance.id, await currentCodeOf(seance, now), now)

    assert.deepEqual(await snapshotTables(), before)
  })

  test('T9 — Étape 5, nominal : un apprenant PRESENT avec le code courant reçoit son ticket et la séance', async ({
    assert,
  }) => {
    const { t0, seance, studentA, classroom, trainer } = await createScanScenario()
    const now = at(t0, 5 * SECOND)

    const result = await service.scan(studentA, seance.id, await currentCodeOf(seance, now), now)

    assert.deepEqual(result.ticket, {
      userId: studentA.id,
      seanceId: seance.id,
      expiresAt: now.plus({ minutes: SIGN_TICKET_TTL_MINUTES }).toUTC().toISO(),
    })
    assert.equal(result.seance.id, seance.id)
    assert.equal(result.seance.classroom.name, classroom.name)
    assert.equal(result.seance.trainer.id, trainer.id)
    assert.deepEqual(spy.reported(), [])
  })

  test('T10 — Étapes 5.2 et 5.5 : un apprenant LATE avec le code précédent est accepté', async ({
    assert,
  }) => {
    const { t0, seance, studentA } = await createScanScenario()
    await setRowStatus(seance.id, studentA.id, 'LATE')
    const now = at(t0, 5 * SECOND)

    const result = await service.scan(studentA, seance.id, await previousCodeOf(seance, now), now)

    assert.equal(result.ticket.userId, studentA.id)
    assert.deepEqual(spy.reported(), [])
  })

  test("T11 — Étape 5.2 : code faux, code d'une autre séance, séance sans QR ou inconnue → QR invalide, non signalé", async ({
    assert,
  }) => {
    const { t0, seance, otherSeance, classroom, studentA } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    const trainerWithoutQr = await createTrainer()
    const seanceWithoutQr = await createSeance(classroom, trainerWithoutQr)
    await markRollCallValidated(seanceWithoutQr, trainerWithoutQr)
    await markStudents(seanceWithoutQr, [studentA], 'PRESENT')
    const codeOfOtherSeance = await currentCodeOf(otherSeance, now)
    const validCode = await currentCodeOf(seance, now)

    const attempts = [
      captureError(() => service.scan(studentA, seance.id, WRONG_CODE, now)),
      captureError(() => service.scan(studentA, seance.id, codeOfOtherSeance, now)),
      captureError(() => service.scan(studentA, seanceWithoutQr.id, WRONG_CODE, now)),
      captureError(() => service.scan(studentA, 999999, validCode, now)),
    ]

    for (const error of await Promise.all(attempts)) {
      assert.instanceOf(error, QrInvalidException)
      assert.equal(error.message, "Ce QR n'est plus valide. Rescannez le QR affiché au tableau.")
    }
    assert.deepEqual(spy.reported(), [])
  })

  test('T12 — Étape 5.3 : séance CLOSED → « Cette séance est clôturée… », signalé', async ({
    assert,
  }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    // Le code est lu avant la clôture : après, le QR refuse de donner son code.
    const code = await currentCodeOf(seance, now)
    await closeSeanceInDatabase(seance.id, now)

    const error = await captureError(() => service.scan(studentA, seance.id, code, now))

    assert.instanceOf(error, ScanSeanceClosedException)
    assert.deepEqual(spy.reported(), [
      { seanceId: seance.id, studentId: studentA.id, reason: SCAN_REFUSAL_REASONS.SEANCE_CLOSED },
    ])
  })

  test('T13 — Étape 5.3 : appel non validé, ou now > ends_at alors que qr.expires_at est plus tard → signature non ouverte, signalé ; pile à ends_at, accepté', async ({
    assert,
  }) => {
    const { t0, seance, classroom, studentA } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    const trainerWithoutValidation = await createTrainer()
    const notValidated = await createSeance(classroom, trainerWithoutValidation, { status: 'OPEN' })
    await insertQr(notValidated, trainerWithoutValidation, 'secret-sans-appel-valide')
    await markStudents(notValidated, [studentA], 'PRESENT')
    const codeOfNotValidated = computeCode('secret-sans-appel-valide', windowIndexAt(now))
    const secret = await secretOf(seance.id)
    await db
      .from('qr_codes')
      .where('seance_id', seance.id)
      .update({ expires_at: seance.endsAt.plus({ hours: 1 }).toJSDate() })
    const justAfterEnd = seance.endsAt.plus({ seconds: 1 })
    const exactlyAtEnd = seance.endsAt

    const notValidatedError = await captureError(() =>
      service.scan(studentA, notValidated.id, codeOfNotValidated, now)
    )
    const afterEndError = await captureError(() =>
      service.scan(
        studentA,
        seance.id,
        computeCode(secret, windowIndexAt(justAfterEnd)),
        justAfterEnd
      )
    )
    const atEnd = await service.scan(
      studentA,
      seance.id,
      computeCode(secret, windowIndexAt(exactlyAtEnd)),
      exactlyAtEnd
    )

    assert.instanceOf(notValidatedError, SignatureNotOpenException)
    assert.instanceOf(afterEndError, SignatureNotOpenException)
    assert.equal(atEnd.ticket.seanceId, seance.id)
    const reason = SCAN_REFUSAL_REASONS.SIGNATURE_NOT_OPEN
    assert.deepEqual(spy.reported(), [
      { seanceId: notValidated.id, studentId: studentA.id, reason },
      { seanceId: seance.id, studentId: studentA.id, reason },
    ])
  })

  test('T14 — Étape 5.4 / R4 apprenant : sans inscription ACTIVE dans la classe de la séance → non inscrit, signalé', async ({
    assert,
  }) => {
    const { t0, seance, classroom, studentX } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    const code = await currentCodeOf(seance, now)
    const leftStudent = await createStudent(classroom, {}, 'LEFT')
    const doneStudent = await createStudent(classroom, {}, 'DONE')
    const neverEnrolled = await createStudentWithoutEnrollment()
    const students = [studentX, leftStudent, doneStudent, neverEnrolled]
    await markStudents(seance, students, 'PRESENT')
    const before = await snapshotTables()

    for (const student of students) {
      const error = await captureError(() => service.scan(student, seance.id, code, now))

      assert.instanceOf(error, NotEnrolledException)
      assert.deepEqual(spy.reported(), [
        { seanceId: seance.id, studentId: student.id, reason: SCAN_REFUSAL_REASONS.NOT_ENROLLED },
      ])
      spy.clear()
    }
    assert.deepEqual(await snapshotTables(), before)
  })

  test("T15 — Étape 5.5 / R7 formateur : ABSENT, EXCUSED ou sans ligne d'émargement → non marqué présent, signalé", async ({
    assert,
  }) => {
    const { t0, seance, classroom, studentA, studentB } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    const code = await currentCodeOf(seance, now)
    const studentWithoutRow = await createStudent(classroom)
    await setRowStatus(seance.id, studentA.id, 'ABSENT')
    await setRowStatus(seance.id, studentB.id, 'EXCUSED')
    const before = await snapshotTables()

    for (const student of [studentA, studentB, studentWithoutRow]) {
      const error = await captureError(() => service.scan(student, seance.id, code, now))

      assert.instanceOf(error, NotMarkedPresentException)
      assert.deepEqual(spy.reported(), [
        {
          seanceId: seance.id,
          studentId: student.id,
          reason: SCAN_REFUSAL_REASONS.NOT_MARKED_PRESENT,
        },
      ])
      spy.clear()
    }
    assert.deepEqual(await snapshotTables(), before)
  })

  test("T16 — Étape 5.6 / R5 apprenant : déjà signé → 409 avec l'heure de la première signature, non signalé", async ({
    assert,
  }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    await markSigned(seance.id, studentA.id, DateTime.fromISO('2026-12-17T09:05:00Z'))
    const before = await readRow(seance.id, studentA.id)

    const error = await captureError(async () =>
      service.scan(studentA, seance.id, await currentCodeOf(seance, now), now)
    )

    assert.instanceOf(error, AlreadySignedException)
    assert.equal(error.message, 'Vous avez déjà signé cette séance à 10:05.')
    assert.deepEqual(spy.reported(), [])
    assert.deepEqual(await readRow(seance.id, studentA.id), before)
  })

  test('T17 — Étape 5 (ordre) : quand deux vérifications échouent, la première est renvoyée (signalée ou non selon elle)', async ({
    assert,
  }) => {
    const { t0, seance, classroom, otherClassroom, studentA, studentB, studentX } =
      await createScanScenario()
    const now = at(t0, 5 * SECOND)
    const code = await currentCodeOf(seance, now)
    const reasons = SCAN_REFUSAL_REASONS
    // Séance sans appel validé, avec son QR inséré directement (code connu).
    const closedWithoutRollCall = await createSeanceWithoutRollCall(classroom, { status: 'CLOSED' })
    const notValidated = await createSeanceWithoutRollCall(otherClassroom, { status: 'OPEN' })
    await setRowStatus(seance.id, studentB.id, 'ABSENT')
    const leftAndAbsent = await createStudent(classroom, {}, 'LEFT')
    await markStudents(seance, [leftAndAbsent], 'ABSENT')
    await markSigned(seance.id, studentA.id, DateTime.fromISO('2026-12-17T09:05:00Z'))
    await setRowStatus(seance.id, studentA.id, 'ABSENT')

    const cases = [
      {
        name: '2 + 5',
        run: () => service.scan(studentB, seance.id, WRONG_CODE, now),
        expected: QrInvalidException,
        reported: [],
      },
      {
        name: '3a + 3b',
        run: () =>
          service.scan(studentA, closedWithoutRollCall.id, closedWithoutRollCall.codeAt(now), now),
        expected: ScanSeanceClosedException,
        reported: [
          {
            seanceId: closedWithoutRollCall.id,
            studentId: studentA.id,
            reason: reasons.SEANCE_CLOSED,
          },
        ],
      },
      {
        name: '3b + 4',
        run: () => service.scan(studentX, notValidated.id, notValidated.codeAt(now), now),
        expected: SignatureNotOpenException,
        reported: [
          { seanceId: notValidated.id, studentId: studentX.id, reason: reasons.SIGNATURE_NOT_OPEN },
        ],
      },
      {
        name: '4 + 5',
        run: () => service.scan(leftAndAbsent, seance.id, code, now),
        expected: NotEnrolledException,
        reported: [
          { seanceId: seance.id, studentId: leftAndAbsent.id, reason: reasons.NOT_ENROLLED },
        ],
      },
      {
        name: '5 + 6',
        run: () => service.scan(studentA, seance.id, code, now),
        expected: NotMarkedPresentException,
        reported: [
          { seanceId: seance.id, studentId: studentA.id, reason: reasons.NOT_MARKED_PRESENT },
        ],
      },
    ]

    for (const { name, run, expected, reported } of cases) {
      const error = await captureError(run)

      assert.instanceOf(error, expected, name)
      assert.deepEqual(spy.reported(), reported, name)
      spy.clear()
    }
  })
})

/**
 * Séance de la classe sans appel validé, avec un QR de secret connu inséré directement.
 * `codeAt(now)` donne le code valide à cet instant.
 */
async function createSeanceWithoutRollCall(
  classroom: Classroom,
  overrides: { status: 'OPEN' | 'CLOSED' }
) {
  const trainer = await createTrainer()
  const closedAt = overrides.status === 'CLOSED' ? DateTime.now() : null
  const seance = await createSeance(classroom, trainer, { ...overrides, closedAt })
  const secret = `secret-${seance.id}`
  await insertQr(seance, trainer, secret)
  return {
    id: seance.id,
    codeAt: (now: DateTime) => computeCode(secret, windowIndexAt(now)),
  }
}

test.group('ScanService.sign', (group) => {
  let spy: ReturnType<typeof spyOnScanRefusals>
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    spy = spyOnScanRefusals()
    return () => spy.restore()
  })
  group.each.teardown(() => freezeNowAt(Date.now())())

  test("T18 — R5 apprenant, nominal : la ligne de l'apprenant est mise à jour avec l'heure du serveur, et rien d'autre ne change", async ({
    assert,
  }) => {
    const { t0, seance, studentA, studentB } = await createScanScenario()
    const now = at(t0, 7 * SECOND)
    freezeNowAt(now.toMillis())
    const ticket = ticketFor(studentA, seance, at(t0, 5 * SECOND))
    const rowBefore = await readRow(seance.id, studentA.id)
    const otherRowBefore = await readRow(seance.id, studentB.id)

    const result = await service.sign(studentA, seance.id, ticket, SIGNATURE, CLIENT, now)

    const row = await readRow(seance.id, studentA.id)
    assert.equal(row.signed_at.getTime(), now.toMillis())
    assert.equal(row.signature, SIGNATURE)
    assert.equal(row.method, 'QR')
    assert.equal(row.ip_address, '203.0.113.7')
    assert.equal(row.user_agent, 'Mozilla/5.0 Test')
    assert.isNull(row.entered_by)
    assert.isNull(row.manual_reason)
    assert.equal(row.status, 'PRESENT')
    assert.isNull(row.final_status)
    assert.equal(row.id, rowBefore.id)
    assert.deepEqual(await readRow(seance.id, studentB.id), otherRowBefore)
    assert.equal(result.emargement.id, rowBefore.id)
    assert.equal(result.emargement.student.id, studentA.id)
    assert.equal(result.seance.id, seance.id)
  })

  test('T19 — le user agent est tronqué à 255 caractères ; absent, il reste nul', async ({
    assert,
  }) => {
    const { t0, seance, studentA, studentB } = await createScanScenario()
    const now = at(t0, 7 * SECOND)
    const longUserAgent = 'U'.repeat(400)

    await service.sign(
      studentA,
      seance.id,
      ticketFor(studentA, seance, now),
      SIGNATURE,
      { ip: CLIENT.ip, userAgent: longUserAgent },
      now
    )
    await service.sign(
      studentB,
      seance.id,
      ticketFor(studentB, seance, now),
      SIGNATURE,
      { ip: CLIENT.ip, userAgent: undefined },
      now
    )

    const rowA = await readRow(seance.id, studentA.id)
    const rowB = await readRow(seance.id, studentB.id)
    assert.equal(rowA.user_agent, longUserAgent.slice(0, 255))
    assert.isNull(rowB.user_agent)
    assert.isNotNull(rowA.signed_at)
    assert.isNotNull(rowB.signed_at)
  })

  test("T20 — D3 / R1 apprenant : sans ticket, ticket d'un autre apprenant, d'une autre séance ou expiré → ticket invalide, rien écrit, non signalé", async ({
    assert,
  }) => {
    const { t0, seance, otherSeance, studentA, studentB } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    const afterExpiration = now.plus({ minutes: SIGN_TICKET_TTL_MINUTES, seconds: 1 })
    const attempts = [
      { ticket: undefined, at: now },
      { ticket: ticketFor(studentB, seance, now), at: now },
      { ticket: ticketFor(studentA, otherSeance, now), at: now },
      { ticket: ticketFor(studentA, seance, now), at: afterExpiration },
    ]
    const before = await snapshotTables()

    for (const attempt of attempts) {
      const error = await captureError(() =>
        service.sign(studentA, seance.id, attempt.ticket, SIGNATURE, CLIENT, attempt.at)
      )

      assert.instanceOf(error, SignTicketInvalidException)
    }
    assert.deepEqual(await snapshotTables(), before)
    assert.deepEqual(spy.reported(), [])
  })

  test('T21 — Parcours 17 : séance clôturée entre le scan et la signature → message dédié, rien écrit, non signalé', async ({
    assert,
  }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const now = at(t0, 7 * SECOND)
    const ticket = ticketFor(studentA, seance, now)
    await closeSeanceInDatabase(seance.id, now)

    const error = await captureError(() =>
      service.sign(studentA, seance.id, ticket, SIGNATURE, CLIENT, now)
    )

    assert.instanceOf(error, SeanceClosedDuringSignException)
    assert.equal(
      error.message,
      "La séance a été clôturée. Votre signature n'a pas été enregistrée."
    )
    assert.isNull(await signedAtOf(seance.id, studentA.id))
    assert.deepEqual(spy.reported(), [])
  })

  test('T22 — R4 et R7 : statut repassé ABSENT ou inscription passée LEFT entre le scan et la signature → refus 5 ou 4, rien écrit', async ({
    assert,
  }) => {
    const { t0, seance, classroom, studentA, studentB } = await createScanScenario()
    const now = at(t0, 7 * SECOND)
    const ticketA = ticketFor(studentA, seance, now)
    const ticketB = ticketFor(studentB, seance, now)
    await setRowStatus(seance.id, studentA.id, 'ABSENT')
    await setEnrollmentStatus(studentB.id, classroom.id, 'LEFT')

    const absentError = await captureError(() =>
      service.sign(studentA, seance.id, ticketA, SIGNATURE, CLIENT, now)
    )
    const leftError = await captureError(() =>
      service.sign(studentB, seance.id, ticketB, SIGNATURE, CLIENT, now)
    )

    assert.instanceOf(absentError, NotMarkedPresentException)
    assert.instanceOf(leftError, NotEnrolledException)
    assert.isNull(await signedAtOf(seance.id, studentA.id))
    assert.isNull(await signedAtOf(seance.id, studentB.id))
    assert.deepEqual(spy.reported(), [])
  })

  test('T23 — R5 apprenant : une seconde signature, même avec un ticket valide, est refusée et ne change pas la première', async ({
    assert,
  }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const first = at(t0, 0)
    freezeNowAt(first.toMillis())
    await service.sign(
      studentA,
      seance.id,
      ticketFor(studentA, seance, first),
      SIGNATURE,
      CLIENT,
      first
    )
    const rowAfterFirst = await readRow(seance.id, studentA.id)
    const second = at(t0, MINUTE)
    freezeNowAt(second.toMillis())

    const error = await captureError(() =>
      service.sign(
        studentA,
        seance.id,
        ticketFor(studentA, seance, second),
        OTHER_SIGNATURE,
        { ip: '198.51.100.9', userAgent: 'Autre appareil' },
        second
      )
    )

    assert.instanceOf(error, AlreadySignedException)
    assert.equal(error.message, `Vous avez déjà signé cette séance à ${parisTime(first)}.`)
    assert.deepEqual(await readRow(seance.id, studentA.id), rowAfterFirst)
  })
})

test.group('ScanService.sign : concurrence', (group) => {
  group.each.setup(truncateAllTables)
  group.each.teardown(truncateAllTables)
  group.each.timeout(20_000)

  test("T24 — R5 apprenant, concurrence : deux signatures simultanées (double clic) n'en enregistrent qu'une", async ({
    assert,
  }) => {
    const ATTEMPTS = 5

    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const classroom = await createClassroom()
      const now = DateTime.now()
      const { seance } = await createSeanceWithQr(classroom, now)
      const student = await createStudent(classroom)
      await markStudents(seance, [student], 'PRESENT')
      const ticket = ticketFor(student, seance, now)

      const [first, second] = await Promise.allSettled([
        service.sign(student, seance.id, ticket, SIGNATURE, CLIENT, now),
        service.sign(student, seance.id, ticket, OTHER_SIGNATURE, CLIENT, now),
      ])

      const outcomes = [first, second]
      const fulfilled = outcomes.filter((outcome) => outcome.status === 'fulfilled')
      const rejected = outcomes.filter(
        (outcome): outcome is PromiseRejectedResult => outcome.status === 'rejected'
      )
      assert.lengthOf(fulfilled, 1)
      assert.lengthOf(rejected, 1)
      assert.instanceOf(rejected[0].reason, AlreadySignedException)
      const winnerSignature = first.status === 'fulfilled' ? SIGNATURE : OTHER_SIGNATURE
      const rows = await db.from('emargements').where('seance_id', seance.id)
      assert.lengthOf(rows, 1)
      assert.equal(rows[0].signature, winnerSignature)
    }
  })
})

type Scenario = Awaited<ReturnType<typeof createScanScenario>>

/** Cas de signature refusée du test T11, avec l'exception d'ESIGN-07 attendue. */
const REFUSED_SIGNATURES = {
  NO_TICKET: SignTicketInvalidException,
  OTHER_STUDENT_TICKET: SignTicketInvalidException,
  CLOSED_BEFORE_SIGN: SeanceClosedDuringSignException,
  MARKED_ABSENT: NotMarkedPresentException,
  ENROLLMENT_LEFT: NotEnrolledException,
  ALREADY_SIGNED: AlreadySignedException,
}
type RefusedSignatureCase = keyof typeof REFUSED_SIGNATURES

/** Place A dans la situation du cas : l'appel suivant à `sign` doit être refusé. */
async function prepareRefusedSignature(
  kind: RefusedSignatureCase,
  scenario: Scenario,
  now: DateTime
) {
  const { seance, classroom, studentA, studentB } = scenario
  const ticket = ticketFor(studentA, seance, now)
  if (kind === 'NO_TICKET') return undefined
  if (kind === 'OTHER_STUDENT_TICKET') return ticketFor(studentB, seance, now)
  if (kind === 'CLOSED_BEFORE_SIGN') await closeSeanceInDatabase(seance.id, now)
  if (kind === 'MARKED_ABSENT') await setRowStatus(seance.id, studentA.id, 'ABSENT')
  if (kind === 'ENROLLMENT_LEFT') await setEnrollmentStatus(studentA.id, classroom.id, 'LEFT')
  if (kind === 'ALREADY_SIGNED') {
    await service.sign(studentA, seance.id, ticket, SIGNATURE, CLIENT, now)
  }
  return ticket
}

/** Lecture de la ligne de l'apprenant, lancée au moment de la diffusion (sur une autre connexion). */
function stubBroadcastThatReadsRow(seance: Seance, student: User) {
  const reads: Promise<any>[] = []
  const stub = stubBroadcast(() => {
    reads.push(readRow(seance.id, student.id))
  })
  return { stub, reads }
}

test.group('ScanService.sign : publication', (group) => {
  group.each.setup(() => truncateAllTables())
  group.each.teardown(() => restoreBroadcast())
  group.each.teardown(() => truncateAllTables())

  test('T10 — R4 formateur, publication après le commit : une signature réussie publie un seul SIGNED, quand la ligne est déjà visible hors transaction', async ({
    assert,
  }) => {
    const { t0, seance, otherSeance, studentA } = await createScanScenario()
    const now = at(t0, 7 * SECOND)
    const ticket = ticketFor(studentA, seance, now)
    const { stub, reads } = stubBroadcastThatReadsRow(seance, studentA)

    await service.sign(studentA, seance.id, ticket, SIGNATURE, CLIENT, now)
    const rowSeenAtPublication = await reads[0]

    const events = stub.publishedOn(`seances/${seance.id}`)
    const row = await readRow(seance.id, studentA.id)
    assert.lengthOf(stub.published(), 1)
    assert.lengthOf(events, 1)
    assert.deepEqual(
      { type: events[0].payload.type, studentId: events[0].payload.studentId },
      { type: 'SIGNED', studentId: studentA.id }
    )
    assert.equal(events[0].payload.method, 'QR')
    assert.equal(isoToMillis(events[0].payload.signedAt), row.signed_at.getTime())
    assert.isNotNull(rowSeenAtPublication.signed_at)
    assert.lengthOf(stub.publishedOn(`seances/${otherSeance.id}`), 0)
  })

  test("T12 — R5 apprenant, concurrence : deux signatures simultanées (double clic) ne publient qu'un seul SIGNED", async ({
    assert,
  }) => {
    const ATTEMPTS = 5
    const stub = stubBroadcast()

    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      stub.clear()
      const classroom = await createClassroom()
      const now = DateTime.now()
      const { seance } = await createSeanceWithQr(classroom, now)
      const student = await createStudent(classroom)
      await markStudents(seance, [student], 'PRESENT')
      const ticket = ticketFor(student, seance, now)

      await Promise.allSettled([
        service.sign(student, seance.id, ticket, SIGNATURE, CLIENT, now),
        service.sign(student, seance.id, ticket, OTHER_SIGNATURE, CLIENT, now),
      ])

      const events = stub.publishedOn(`seances/${seance.id}`)
      const row = await readRow(seance.id, student.id)
      assert.lengthOf(events, 1)
      assert.equal(events[0].payload.type, 'SIGNED')
      assert.equal(isoToMillis(events[0].payload.signedAt), row.signed_at.getTime())
    }
  }).timeout(20_000)
})

test.group('ScanService.sign et scan : diffusion', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.teardown(() => restoreBroadcast())
  group.each.teardown(() => restoreLogError())

  const REFUSED_CASES = Object.keys(REFUSED_SIGNATURES) as RefusedSignatureCase[]
  REFUSED_CASES.forEach((kind) => {
    test(`T11 — une signature refusée ne publie rien (${kind})`, async ({ assert }) => {
      const scenario = await createScanScenario()
      const { t0, seance, studentA } = scenario
      const now = at(t0, 7 * SECOND)
      const stub = stubBroadcast()
      const ticket = await prepareRefusedSignature(kind, scenario, now)
      const publishedBefore = stub.published().length

      const error = await captureError(() =>
        service.sign(studentA, seance.id, ticket, OTHER_SIGNATURE, CLIENT, now)
      )

      assert.instanceOf(error, REFUSED_SIGNATURES[kind])
      assert.lengthOf(stub.published(), publishedBefore)
    })
  })

  test('T13 — une diffusion qui échoue ne fait pas échouer la signature', async ({ assert }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const now = at(t0, 7 * SECOND)
    const ticket = ticketFor(studentA, seance, now)
    stubBroadcastThatThrows()
    const errorSpy = spyOnLogError()

    const result = await service.sign(studentA, seance.id, ticket, SIGNATURE, CLIENT, now)

    const row = await readRow(seance.id, studentA.id)
    assert.equal(result.emargement.id, row.id)
    assert.equal(result.seance.id, seance.id)
    assert.equal(row.signed_at.getTime(), now.toMillis())
    assert.equal(row.signature, SIGNATURE)
    assert.equal(row.method, 'QR')
    assert.lengthOf(errorSpy.calls(), 1)
  })

  test('T14 — le scan transmet son heure now au signalement : le refus est diffusé avec cette heure', async ({
    assert,
  }) => {
    const { t0, seance, studentA } = await createScanScenario()
    const now = at(t0, 5 * SECOND)
    await setRowStatus(seance.id, studentA.id, 'ABSENT')
    const code = await currentCodeOf(seance, now)
    const rowBefore = await readRow(seance.id, studentA.id)
    const stub = stubBroadcast()

    const error = await captureError(() => service.scan(studentA, seance.id, code, now))

    const events = stub.publishedOn(`seances/${seance.id}`)
    assert.instanceOf(error, NotMarkedPresentException)
    assert.lengthOf(stub.published(), 1)
    assert.equal(events[0].payload.type, 'SCAN_REFUSED')
    assert.equal(events[0].payload.studentId, studentA.id)
    assert.equal(events[0].payload.reason, 'NOT_MARKED_PRESENT')
    assert.equal(isoToMillis(events[0].payload.refusedAt), now.toMillis())
    assert.deepEqual(await readRow(seance.id, studentA.id), rowBefore)
  })
})
