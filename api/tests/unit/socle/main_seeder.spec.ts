import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import MainSeeder from '#database/seeders/main_seeder'
import User from '#models/user'
import Classroom from '#models/classroom'
import Enrollment from '#models/enrollment'
import Seance from '#models/seance'
import QrCode from '#models/qr_code'
import Emargement from '#models/emargement'
import EmargementCorrection from '#models/emargement_correction'

/**
 * Le seed hache 10 mots de passe : on laisse plus que les 2 s par défaut.
 */
const SEED_TEST_TIMEOUT = 15_000

/**
 * Tolérance sur les heures calculées à partir de « maintenant » au moment du seed.
 */
const TOLERANCE_MINUTES = 1

/**
 * Horaires du seed (plan, section « Seed »), en minutes.
 */
const MINUTES_PER_DAY = 24 * 60
const SEANCE_DURATION_MINUTES = 120
const CURRENT_SEANCES_STARTED_MINUTES_AGO = 10
const S3_STARTED_MINUTES_AGO = MINUTES_PER_DAY + 10
const S4_STARTS_IN_MINUTES = MINUTES_PER_DAY
const S5_STARTS_IN_MINUTES = 7 * MINUTES_PER_DAY

/**
 * Événements de S3, en minutes après son début.
 */
const S3_ROLL_CALL_VALIDATED_AFTER = 5
const S3_MANUAL_PRESENCE_AFTER = 10
const S3_CORRECTION_AFTER = 20
const S3_QR_SIGNATURE_AFTER = 25

/**
 * Lance le seed de démo dans la transaction du test (base vide au départ).
 */
async function runSeed() {
  await new MainSeeder(db.connection()).run()
}

function findUser(email: string) {
  return User.findByOrFail('email', email)
}

/**
 * Minutes écoulées entre `from` et `to` (négatif si `to` est avant `from`).
 */
function minutesBetween(from: DateTime, to: DateTime) {
  return to.diff(from, 'minutes').minutes
}

/**
 * Retrouve S1 à S5 : S3 (hier) < S1 = S2 (il y a 10 min) < S4 (demain) < S5 (dans 7 jours).
 * S1 et S2 ont les mêmes horaires : on les distingue par leur formateur.
 */
async function findSeedSeances() {
  const trainer1 = await findUser('formateur1@esign.test')
  const seances = await Seance.query().orderBy('starts_at').orderBy('id')
  const [s3, firstCurrent, secondCurrent, s4, s5] = seances
  const s1 = firstCurrent.trainerId === trainer1.id ? firstCurrent : secondCurrent
  const s2 = s1 === firstCurrent ? secondCurrent : firstCurrent
  return { seances, s1, s2, s3, s4, s5 }
}

/**
 * C1 : la classe des apprenants 1 à 7 ; C2 : active sans inscrit ; C3 : archivée.
 */
async function findSeedClassrooms() {
  const student1 = await findUser('apprenant1@esign.test')
  const enrollment = await Enrollment.findByOrFail('user_id', student1.id)
  const classrooms = await Classroom.query().orderBy('id')
  const c1 = await Classroom.findOrFail(enrollment.classroomId)
  const c3 = await Classroom.query().where('is_archived', true).firstOrFail()
  const c2 = classrooms.find((classroom) => classroom.id !== c1.id && classroom.id !== c3.id)
  return { classrooms, c1, c2, c3 }
}

test.group('Seed de démo (MainSeeder)', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('U29 — Seed de démo : le seed ne tourne qu’en développement et crée les 10 comptes attendus', async ({
    assert,
  }) => {
    await runSeed()

    const users = await User.query().orderBy('email')
    const emailsByRole = (role: string) =>
      users.filter((user) => user.role === role).map((user) => user.email)
    const inactiveEmails = users.filter((user) => !user.isActive).map((user) => user.email)

    assert.deepEqual(MainSeeder.environment, ['development'])
    assert.lengthOf(users, 10)
    assert.deepEqual(emailsByRole('ADMIN'), ['admin@esign.test'])
    assert.deepEqual(emailsByRole('FORMATEUR'), ['formateur1@esign.test', 'formateur2@esign.test'])
    assert.deepEqual(emailsByRole('APPRENANT'), [
      'apprenant1@esign.test',
      'apprenant2@esign.test',
      'apprenant3@esign.test',
      'apprenant4@esign.test',
      'apprenant5@esign.test',
      'apprenant6@esign.test',
      'apprenant7@esign.test',
    ])
    assert.deepEqual(inactiveEmails, ['apprenant7@esign.test'])
    // Un compte par rôle se connecte avec le mot de passe de démo.
    assert.exists(await User.verifyCredentials('admin@esign.test', 'password'))
    assert.exists(await User.verifyCredentials('formateur1@esign.test', 'password'))
    assert.exists(await User.verifyCredentials('apprenant1@esign.test', 'password'))
  }).timeout(SEED_TEST_TIMEOUT)

  test('U30 — Seed de démo : classes et inscriptions', async ({ assert }) => {
    await runSeed()

    const { classrooms, c1, c2, c3 } = await findSeedClassrooms()
    const c1Enrollments = await Enrollment.query()
      .where('classroom_id', c1.id)
      .preload('user')
      .orderBy('id')
    const emailsWithStatus = (status: string) =>
      c1Enrollments
        .filter((enrollment) => enrollment.status === status)
        .map((enrollment) => enrollment.user.email)
        .sort()
    const leftEnrollment = c1Enrollments.find((enrollment) => enrollment.status === 'LEFT')
    const c2Enrollments = await Enrollment.query().where('classroom_id', c2!.id)

    assert.lengthOf(classrooms, 3)
    assert.deepEqual(emailsWithStatus('ACTIVE'), [
      'apprenant1@esign.test',
      'apprenant2@esign.test',
      'apprenant3@esign.test',
      'apprenant4@esign.test',
      'apprenant5@esign.test',
      'apprenant6@esign.test',
    ])
    assert.deepEqual(emailsWithStatus('LEFT'), ['apprenant7@esign.test'])
    assert.lengthOf(c1Enrollments, 7)
    assert.isNotNull(leftEnrollment!.leftAt)
    assert.isFalse(c2!.isArchived)
    assert.lengthOf(c2Enrollments, 0)
    assert.isTrue(c3.isArchived)
    assert.isTrue(c3.endDate < DateTime.now().startOf('day'))
  }).timeout(SEED_TEST_TIMEOUT)

  test('U31 — Seed de démo, R2 formateur : séances S1, S2, S4, S5 et état « en cours » juste après le seed', async ({
    assert,
  }) => {
    await runSeed()
    const now = DateTime.now()

    const { seances, s1, s2, s4, s5 } = await findSeedSeances()
    const trainer1 = await findUser('formateur1@esign.test')
    const trainer2 = await findUser('formateur2@esign.test')
    const { c1, c2 } = await findSeedClassrooms()
    const qrCodeCount = await QrCode.query().count('* as total').firstOrFail()
    const emargementsOutsideS3 = await Emargement.query().whereIn('seance_id', [
      s1.id,
      s2.id,
      s4.id,
      s5.id,
    ])

    assert.lengthOf(seances, 5)
    assert.deepEqual([s1.trainerId, s1.classroomId], [trainer1.id, c1.id])
    assert.deepEqual([s2.trainerId, s2.classroomId], [trainer2.id, c2!.id])
    // S1 et S2 : commencées il y a environ 10 min, 2 h, PLANNED, appel non fait, en cours.
    assert.deepEqual([s1.status, s2.status], ['PLANNED', 'PLANNED'])
    assert.deepEqual([s1.rollCallValidatedAt, s2.rollCallValidatedAt], [null, null])
    assert.deepEqual([s1.isCurrent(now), s2.isCurrent(now)], [true, true])
    assert.closeTo(
      minutesBetween(s1.startsAt, now),
      CURRENT_SEANCES_STARTED_MINUTES_AGO,
      TOLERANCE_MINUTES
    )
    assert.closeTo(
      minutesBetween(s2.startsAt, now),
      CURRENT_SEANCES_STARTED_MINUTES_AGO,
      TOLERANCE_MINUTES
    )
    assert.equal(minutesBetween(s1.startsAt, s1.endsAt), SEANCE_DURATION_MINUTES)
    assert.equal(minutesBetween(s2.startsAt, s2.endsAt), SEANCE_DURATION_MINUTES)
    // S4 dans environ 1 jour, S5 dans environ 7 jours : F1, C1, PLANNED, pas en cours.
    assert.closeTo(minutesBetween(now, s4.startsAt), S4_STARTS_IN_MINUTES, TOLERANCE_MINUTES)
    assert.closeTo(minutesBetween(now, s5.startsAt), S5_STARTS_IN_MINUTES, TOLERANCE_MINUTES)
    assert.deepEqual([s4.trainerId, s5.trainerId], [trainer1.id, trainer1.id])
    assert.deepEqual([s4.classroomId, s5.classroomId], [c1.id, c1.id])
    assert.deepEqual([s4.status, s5.status], ['PLANNED', 'PLANNED'])
    assert.deepEqual([s4.isCurrent(now), s5.isCurrent(now)], [false, false])
    // Aucun QR nulle part, aucun émargement en dehors de S3.
    assert.equal(Number(qrCodeCount.$extras.total), 0)
    assert.lengthOf(emargementsOutsideS3, 0)
  }).timeout(SEED_TEST_TIMEOUT)

  test('U32 — Seed de démo, statut final et R9 formateur : S3 couvre les 6 lignes du tableau du statut final, avec une présence manuelle et une correction tracée', async ({
    assert,
  }) => {
    await runSeed()
    const now = DateTime.now()

    const { s3 } = await findSeedSeances()
    const trainer1 = await findUser('formateur1@esign.test')
    const { c1 } = await findSeedClassrooms()
    const emargements = await Emargement.query().where('seance_id', s3.id).preload('student')
    const byEmail = Object.fromEntries(
      emargements.map((emargement) => [emargement.student.email, emargement])
    )
    const manual = byEmail['apprenant1@esign.test']
    const signedByQr = byEmail['apprenant3@esign.test']
    const corrections = await EmargementCorrection.query()

    // La séance S3 elle-même.
    assert.deepEqual([s3.trainerId, s3.classroomId, s3.status], [trainer1.id, c1.id, 'CLOSED'])
    assert.closeTo(minutesBetween(s3.startsAt, now), S3_STARTED_MINUTES_AGO, TOLERANCE_MINUTES)
    assert.equal(minutesBetween(s3.startsAt, s3.endsAt), SEANCE_DURATION_MINUTES)
    assert.equal(minutesBetween(s3.startsAt, s3.rollCallValidatedAt!), S3_ROLL_CALL_VALIDATED_AFTER)
    assert.equal(s3.closedAt!.toMillis(), s3.endsAt.toMillis())
    assert.isFalse(s3.isCurrent(now))

    // 6 émargements, un par inscrit actif (aucun pour apprenant7, sorti de la formation).
    assert.lengthOf(emargements, 6)
    assert.notProperty(byEmail, 'apprenant7@esign.test')

    // apprenant1 : présent, présence manuelle saisie par F1.
    assert.deepInclude(manual.serialize(), {
      status: 'PRESENT',
      method: 'MANUAL',
      manualReason: 'Téléphone déchargé',
      enteredBy: trainer1.id,
      signature: null,
      finalStatus: 'PRESENT',
    })
    assert.equal(minutesBetween(s3.startsAt, manual.signedAt!), S3_MANUAL_PRESENCE_AFTER)

    // apprenant3 : en retard, signé par QR.
    assert.deepInclude(signedByQr.serialize(), {
      status: 'LATE',
      method: 'QR',
      ipAddress: '192.0.2.10',
      finalStatus: 'LATE',
    })
    assert.equal(minutesBetween(s3.startsAt, signedByQr.signedAt!), S3_QR_SIGNATURE_AFTER)
    assert.match(signedByQr.signature!, /^data:image\/png;base64,/)
    assert.isNotEmpty(signedByQr.userAgent)

    // Les 4 autres lignes du tableau : non signés.
    assert.deepInclude(byEmail['apprenant2@esign.test'].serialize(), {
      status: 'PRESENT',
      signedAt: null,
      finalStatus: 'ABSENT',
    })
    assert.deepInclude(byEmail['apprenant4@esign.test'].serialize(), {
      status: 'LATE',
      signedAt: null,
      finalStatus: 'ABSENT',
    })
    assert.deepInclude(byEmail['apprenant5@esign.test'].serialize(), {
      status: 'ABSENT',
      signedAt: null,
      finalStatus: 'ABSENT',
    })
    assert.deepInclude(byEmail['apprenant6@esign.test'].serialize(), {
      status: 'EXCUSED',
      signedAt: null,
      finalStatus: 'EXCUSED',
    })

    // Une seule correction tracée, sur l'émargement d'apprenant3.
    assert.lengthOf(corrections, 1)
    assert.deepInclude(corrections[0].serialize(), {
      emargementId: signedByQr.id,
      field: 'status',
      oldValue: 'ABSENT',
      newValue: 'LATE',
      reason: "Arrivé après l'appel",
      changedBy: trainer1.id,
    })
    assert.equal(minutesBetween(s3.startsAt, corrections[0].createdAt), S3_CORRECTION_AFTER)
  }).timeout(SEED_TEST_TIMEOUT)
})
