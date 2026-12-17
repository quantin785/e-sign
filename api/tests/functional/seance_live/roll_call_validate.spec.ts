import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import Seance from '#models/seance'
import Emargement from '#models/emargement'
import { FACTORY_PASSWORD } from '#database/factories/user_factory'
import { ACCESS_DENIED, INVALID_CSRF, NOT_LOGGED_IN } from '../socle/auth_requests.js'
import { TestBrowser } from '../socle/test_browser.js'
import {
  ACTIVE_STUDENT_COUNT,
  createActiveStudents,
  createAdmin,
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  markStudents,
  seanceStatusOf,
  timesInDays,
  truncateAllTables,
  validatedAtOf,
} from '../../unit/seance_live/roll_call_fixtures.js'
import { NOT_FOUND, postValidate, validateUrl } from './roll_call_requests.js'

/** Séance en cours de F1 sur C1 (6 inscrits ACTIVE, 1 inscrit LEFT), plus F2 et un admin. */
async function createScenario() {
  const trainer = await createTrainer()
  const otherTrainer = await createTrainer()
  const admin = await createAdmin()
  const classroom = await createClassroom()
  const students = await createActiveStudents(classroom)
  await createStudent(classroom, {}, 'LEFT')
  const seance = await createSeance(classroom, trainer)
  return { trainer, otherTrainer, admin, classroom, students, seance }
}

/** Scénario dont les 6 inscrits ont déjà un statut (appel complet, non validé). */
async function createCompleteScenario() {
  const scenario = await createScenario()
  await markStudents(scenario.seance, scenario.students, 'PRESENT')
  return scenario
}

test.group('POST /api/seances/:id/roll-call/validate', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('T70 — R7 formateur : un inscrit sans statut : 422 avec le nombre manquant, rien de validé', async ({
    client,
    assert,
  }) => {
    const { trainer, seance, students } = await createScenario()
    await markStudents(seance, students.slice(0, 4), 'PRESENT')

    const response = await postValidate(client, seance.id, trainer)

    response.assertStatus(422)
    response.assertBody({ message: 'Il manque le statut de 2 apprenant(s).' })
    assert.isNull(await validatedAtOf(seance.id))
  })

  test('T71 — tous les statuts présents : 200, heure du serveur, auteur = F1, séance OPEN', async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createCompleteScenario()
    const before = DateTime.now()

    const response = await postValidate(client, seance.id, trainer)

    const after = DateTime.now()
    response.assertStatus(200)
    assert.isNotNull(response.body().seance.rollCallValidatedAt)
    assert.isFalse(response.body().isEditable)
    const savedSeance = await Seance.findOrFail(seance.id)
    assert.isTrue(savedSeance.rollCallValidatedAt! >= before)
    assert.isTrue(savedSeance.rollCallValidatedAt! <= after)
    assert.equal(savedSeance.rollCallValidatedBy, trainer.id)
    assert.equal(savedSeance.status, 'OPEN')
  })

  test('T72 — l’admin qui valide est tracé : roll_call_validated_by = admin.id', async ({
    client,
    assert,
  }) => {
    const { admin, trainer, seance } = await createCompleteScenario()

    const response = await postValidate(client, seance.id, admin)

    response.assertStatus(200)
    const savedSeance = await Seance.findOrFail(seance.id)
    assert.equal(savedSeance.rollCallValidatedBy, admin.id)
    assert.notEqual(savedSeance.rollCallValidatedBy, trainer.id)
  })

  test('T73 — R1 formateur : le corps du POST est ignoré (auteur et date)', async ({
    client,
    assert,
  }) => {
    const { trainer, otherTrainer, seance } = await createCompleteScenario()
    const before = DateTime.now()
    const body = {
      rollCallValidatedBy: otherTrainer.id,
      rollCallValidatedAt: '2030-01-01T00:00:00.000Z',
      userId: otherTrainer.id,
      trainerId: otherTrainer.id,
    }

    const response = await postValidate(client, seance.id, trainer, body)

    response.assertStatus(200)
    const savedSeance = await Seance.findOrFail(seance.id)
    assert.equal(savedSeance.rollCallValidatedBy, trainer.id)
    assert.equal(savedSeance.trainerId, trainer.id)
    assert.isTrue(savedSeance.rollCallValidatedAt! >= before)
    assert.isTrue(savedSeance.rollCallValidatedAt! <= DateTime.now())
  })

  test('T77 — R1 formateur : F2 reçoit 403, rien de validé', async ({ client, assert }) => {
    const { otherTrainer, seance } = await createCompleteScenario()

    const response = await postValidate(client, seance.id, otherTrainer)

    response.assertStatus(403)
    response.assertBody(ACCESS_DENIED)
    assert.isNull(await validatedAtOf(seance.id))
  })

  test('T78 — un apprenant reçoit 403, rien de validé', async ({ client, assert }) => {
    const { students, seance } = await createCompleteScenario()

    const response = await postValidate(client, seance.id, students[0])

    response.assertStatus(403)
    assert.isNull(await validatedAtOf(seance.id))
  })

  test('T79 — non connecté : 401', async ({ client }) => {
    const { seance } = await createCompleteScenario()

    const response = await postValidate(client, seance.id)

    response.assertStatus(401)
    response.assertBody(NOT_LOGGED_IN)
  })

  test('T80 — R2 formateur : F1 sur une séance passée ou à venir : 403, rien de validé', async ({
    client,
    assert,
  }) => {
    const { trainer, classroom, students } = await createScenario()
    const past = await createSeance(classroom, trainer, timesInDays(-1))
    const upcoming = await createSeance(classroom, trainer, timesInDays(1))
    await markStudents(past, students, 'PRESENT')
    await markStudents(upcoming, students, 'PRESENT')

    const onPast = await postValidate(client, past.id, trainer)
    const onUpcoming = await postValidate(client, upcoming.id, trainer)

    onPast.assertStatus(403)
    onUpcoming.assertStatus(403)
    assert.isNull(await validatedAtOf(past.id))
    assert.isNull(await validatedAtOf(upcoming.id))
  })

  test('T81 — F1 sur sa séance CLOSED : 403', async ({ client }) => {
    const { trainer, classroom } = await createScenario()
    const closed = await createSeance(classroom, trainer, { ...timesInDays(-3), status: 'CLOSED' })

    const response = await postValidate(client, closed.id, trainer)

    response.assertStatus(403)
  })

  test('T83 — CSRF : POST sans jeton ou avec un faux jeton : 403, rien de validé', async ({
    assert,
  }) => {
    const { trainer, seance } = await createCompleteScenario()
    const browser = new TestBrowser()
    await browser.login(trainer.email, FACTORY_PASSWORD)

    const withoutToken = await browser.post(validateUrl(seance.id), {}, { xsrfToken: null })
    const withFakeToken = await browser.post(validateUrl(seance.id), {}, { xsrfToken: 'faux' })

    assert.equal(withoutToken.status, 403)
    assert.deepEqual(withoutToken.body, INVALID_CSRF)
    assert.equal(withFakeToken.status, 403)
    assert.deepEqual(withFakeToken.body, INVALID_CSRF)
    assert.isNull(await validatedAtOf(seance.id))
  })

  test('T84 — séance inexistante : 404 « Ressource introuvable. »', async ({ client }) => {
    const { trainer } = await createScenario()

    const response = await postValidate(client, 999999, trainer)

    response.assertStatus(404)
    response.assertBody(NOT_FOUND)
  })

  test('T85 — la validation ne fait que valider : ni signature, ni final_status, ni QR', async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createCompleteScenario()

    const response = await postValidate(client, seance.id, trainer)

    response.assertStatus(200)
    const rows = await Emargement.query().where('seanceId', seance.id)
    const qrCodes = await db.from('qr_codes').where('seance_id', seance.id)
    assert.lengthOf(rows, ACTIVE_STUDENT_COUNT)
    rows.forEach((row) => {
      assert.isNull(row.finalStatus)
      assert.isNull(row.signedAt)
      assert.isNull(row.method)
    })
    assert.notEqual(await seanceStatusOf(seance.id), 'CLOSED')
    assert.lengthOf(qrCodes, 0)
    const rawBody = JSON.stringify(response.body())
    ;['signature', 'ipAddress', 'userAgent', 'email'].forEach((forbidden) =>
      assert.notInclude(rawBody, forbidden)
    )
  })
})

/**
 * Vrais commits (deux requêtes qui se disputent le verrou de la séance) :
 * pas de transaction globale, on vide les tables avant et après chaque test.
 */
test.group('POST /api/seances/:id/roll-call/validate : concurrence', (group) => {
  group.each.setup(truncateAllTables)
  group.each.teardown(truncateAllTables)
  group.each.setup(() => limiter.clear())

  test('T76 — double clic : un 200 et un 409, une seule validation', async ({ client, assert }) => {
    const { trainer, seance } = await createCompleteScenario()

    const [first, second] = await Promise.all([
      postValidate(client, seance.id, trainer),
      postValidate(client, seance.id, trainer),
    ])

    assert.sameMembers([first.status(), second.status()], [200, 409])
    assert.isNotNull(await validatedAtOf(seance.id))
  })
})
