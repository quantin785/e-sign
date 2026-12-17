import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import Seance from '#models/seance'
import Emargement from '#models/emargement'
import { FACTORY_PASSWORD } from '#database/factories/user_factory'
import { ACCESS_DENIED, INVALID_CSRF, NOT_LOGGED_IN } from '../socle/auth_requests.js'
import { TestBrowser } from '../socle/test_browser.js'
import {
  ACTIVE_STUDENT_COUNT,
  countAllEmargements,
  countEmargements,
  countEmargementsOfStudent,
  createActiveStudents,
  createAdmin,
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  entriesFor,
  seanceStatusOf,
  timesInDays,
  truncateAllTables,
} from '../../unit/seance_live/roll_call_fixtures.js'
import {
  NOT_FOUND,
  SEANCE_CLOSED,
  putAsBrowser,
  putRollCall,
  rollCallUrl,
} from './roll_call_requests.js'

/** Séance en cours de F1 sur C1 (6 inscrits ACTIVE, 1 inscrit LEFT), plus F2 et un admin. */
async function createScenario() {
  const trainer = await createTrainer()
  const otherTrainer = await createTrainer()
  const admin = await createAdmin()
  const classroom = await createClassroom()
  const students = await createActiveStudents(classroom)
  const leftStudent = await createStudent(classroom, {}, 'LEFT')
  const seance = await createSeance(classroom, trainer)
  return { trainer, otherTrainer, admin, classroom, students, leftStudent, seance }
}

test.group('PUT /api/seances/:id/roll-call', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('T51 — F1 enregistre 3 statuts sur S1 PLANNED : 3 lignes, séance OPEN, réponse 3 statuts + 3 null', async ({
    client,
    assert,
  }) => {
    const { trainer, seance, students } = await createScenario()
    const entries = [
      { studentId: students[0].id, status: 'PRESENT' },
      { studentId: students[1].id, status: 'LATE' },
      { studentId: students[2].id, status: 'ABSENT' },
    ]

    const response = await putRollCall(client, seance.id, { entries }, trainer)

    response.assertStatus(200)
    const statuses = response.body().students.map((student: any) => student.status)
    assert.lengthOf(
      statuses.filter((status: string | null) => status !== null),
      3
    )
    assert.lengthOf(
      statuses.filter((status: string | null) => status === null),
      3
    )
    const rows = await Emargement.query().where('seanceId', seance.id)
    assert.lengthOf(rows, 3)
    rows.forEach((row) => {
      assert.isNull(row.finalStatus)
      assert.isNull(row.signedAt)
      assert.isNull(row.method)
    })
    assert.equal(await seanceStatusOf(seance.id), 'OPEN')
  })

  test('T53 — PUT complet des 6 inscrits : 6 statuts, appel pas encore validé, toujours modifiable', async ({
    client,
    assert,
  }) => {
    const { trainer, seance, students } = await createScenario()

    const response = await putRollCall(
      client,
      seance.id,
      { entries: entriesFor(students, 'PRESENT') },
      trainer
    )

    response.assertStatus(200)
    assert.lengthOf(response.body().students, ACTIVE_STUDENT_COUNT)
    response.body().students.forEach((student: any) => assert.equal(student.status, 'PRESENT'))
    assert.isNull(response.body().seance.rollCallValidatedAt)
    assert.isTrue(response.body().isEditable)
  })

  test('T54 — corps invalide : 422 { errors }, aucune ligne écrite', async ({ client, assert }) => {
    const { trainer, seance, students } = await createScenario()
    const studentId = students[0].id
    const invalidBodies = [
      { entries: [{ studentId, status: 'PRESENTT' }] },
      { entries: [{ status: 'PRESENT' }] },
      { entries: [{ studentId: 'abc', status: 'PRESENT' }] },
      { entries: [] },
      {},
      {
        entries: [
          { studentId, status: 'PRESENT' },
          { studentId, status: 'ABSENT' },
        ],
      },
    ]

    const responses = []
    for (const body of invalidBodies) {
      responses.push(await putRollCall(client, seance.id, body, trainer))
    }

    responses.forEach((response) => {
      response.assertStatus(422)
      assert.isArray(response.body().errors)
      assert.isNotEmpty(response.body().errors)
    })
    assert.equal(await countEmargements(seance.id), 0)
    assert.equal(await seanceStatusOf(seance.id), 'PLANNED')
  })

  test('T56 — apprenant d’une autre classe : 422, aucune ligne créée pour lui', async ({
    client,
    assert,
  }) => {
    const { trainer, seance } = await createScenario()
    const outsider = await createStudent(await createClassroom())

    const response = await putRollCall(
      client,
      seance.id,
      { entries: entriesFor([outsider], 'PRESENT') },
      trainer
    )

    response.assertStatus(422)
    assert.equal(await countEmargementsOfStudent(outsider.id), 0)
  })

  test('T58 — R1 formateur : F2 reçoit 403 sur S1, rien d’écrit', async ({ client, assert }) => {
    const { otherTrainer, seance, students } = await createScenario()

    const response = await putRollCall(
      client,
      seance.id,
      { entries: entriesFor(students, 'PRESENT') },
      otherTrainer
    )

    response.assertStatus(403)
    response.assertBody(ACCESS_DENIED)
    assert.equal(await countEmargements(seance.id), 0)
    assert.equal(await seanceStatusOf(seance.id), 'PLANNED')
  })

  test('T59 — un apprenant de C1, même avec sa propre ligne dans le corps, reçoit 403', async ({
    client,
    assert,
  }) => {
    const { seance, students } = await createScenario()

    const response = await putRollCall(
      client,
      seance.id,
      { entries: entriesFor([students[0]], 'PRESENT') },
      students[0]
    )

    response.assertStatus(403)
    assert.equal(await countEmargements(seance.id), 0)
  })

  test('T60 — non connecté : 401', async ({ client }) => {
    const { seance, students } = await createScenario()

    const response = await putRollCall(client, seance.id, {
      entries: entriesFor(students, 'PRESENT'),
    })

    response.assertStatus(401)
    response.assertBody(NOT_LOGGED_IN)
  })

  test('T61 — R2 formateur : F1 sur une séance passée ou à venir reçoit 403, rien d’écrit', async ({
    client,
    assert,
  }) => {
    const { trainer, classroom, students } = await createScenario()
    const past = await createSeance(classroom, trainer, timesInDays(-1))
    const upcoming = await createSeance(classroom, trainer, timesInDays(1))

    const onPast = await putRollCall(
      client,
      past.id,
      { entries: entriesFor(students, 'PRESENT') },
      trainer
    )
    const onUpcoming = await putRollCall(
      client,
      upcoming.id,
      { entries: entriesFor(students, 'PRESENT') },
      trainer
    )

    onPast.assertStatus(403)
    onUpcoming.assertStatus(403)
    assert.equal(await countEmargements(past.id), 0)
    assert.equal(await countEmargements(upcoming.id), 0)
  })

  test('T62 — F1 sur sa séance CLOSED : 403, rien d’écrit', async ({ client, assert }) => {
    const { trainer, classroom, students } = await createScenario()
    const closed = await createSeance(classroom, trainer, { ...timesInDays(-3), status: 'CLOSED' })

    const response = await putRollCall(
      client,
      closed.id,
      { entries: entriesFor(students, 'PRESENT') },
      trainer
    )

    response.assertStatus(403)
    assert.equal(await countEmargements(closed.id), 0)
  })

  test('T63 — admin sur une séance CLOSED : 409 « La séance est clôturée. », rien d’écrit', async ({
    client,
    assert,
  }) => {
    const { admin, trainer, classroom, students } = await createScenario()
    const closed = await createSeance(classroom, trainer, { ...timesInDays(-3), status: 'CLOSED' })

    const response = await putRollCall(
      client,
      closed.id,
      { entries: entriesFor(students, 'PRESENT') },
      admin
    )

    response.assertStatus(409)
    response.assertBody(SEANCE_CLOSED)
    assert.equal(await countEmargements(closed.id), 0)
  })

  test('T64 — admin sur la séance en cours d’un formateur : 200, lignes créées, séance OPEN', async ({
    client,
    assert,
  }) => {
    const { admin, seance, students } = await createScenario()

    const response = await putRollCall(
      client,
      seance.id,
      { entries: entriesFor(students.slice(0, 2), 'LATE') },
      admin
    )

    response.assertStatus(200)
    assert.equal(await countEmargements(seance.id), 2)
    assert.equal(await seanceStatusOf(seance.id), 'OPEN')
  })

  test('T66 — CSRF : PUT sans jeton ou avec un faux jeton : 403, rien d’écrit', async ({
    assert,
  }) => {
    const { trainer, seance, students } = await createScenario()
    const browser = new TestBrowser()
    await browser.login(trainer.email, FACTORY_PASSWORD)
    const body = { entries: entriesFor(students, 'PRESENT') }

    const withoutToken = await putAsBrowser(browser, rollCallUrl(seance.id), body, null)
    const withFakeToken = await putAsBrowser(browser, rollCallUrl(seance.id), body, 'faux')

    assert.equal(withoutToken.status, 403)
    assert.deepEqual(withoutToken.body, INVALID_CSRF)
    assert.equal(withFakeToken.status, 403)
    assert.deepEqual(withFakeToken.body, INVALID_CSRF)
    assert.equal(await countEmargements(seance.id), 0)
    assert.equal(await seanceStatusOf(seance.id), 'PLANNED')
  })

  test('T67 — séance inexistante : 404 « Ressource introuvable. »', async ({ client, assert }) => {
    const { trainer, students } = await createScenario()
    const emargementsBefore = await countAllEmargements()

    const response = await putRollCall(
      client,
      999999,
      { entries: entriesFor(students, 'PRESENT') },
      trainer
    )

    response.assertStatus(404)
    response.assertBody(NOT_FOUND)
    assert.equal(await countAllEmargements(), emargementsBefore)
  })

  test('T68 — R1 formateur : les champs d’auteur du corps sont ignorés', async ({
    client,
    assert,
  }) => {
    const { trainer, otherTrainer, admin, seance, students } = await createScenario()
    const body = {
      entries: entriesFor(students.slice(0, 2), 'PRESENT'),
      userId: otherTrainer.id,
      trainerId: otherTrainer.id,
      rollCallValidatedBy: admin.id,
      enteredBy: admin.id,
      finalStatus: 'ABSENT',
      status: 'CLOSED',
    }

    const response = await putRollCall(client, seance.id, body, trainer)

    response.assertStatus(200)
    const savedSeance = await Seance.findOrFail(seance.id)
    const rows = await Emargement.query().where('seanceId', seance.id)
    assert.equal(savedSeance.trainerId, trainer.id)
    assert.isNull(savedSeance.rollCallValidatedBy)
    assert.equal(savedSeance.status, 'OPEN')
    assert.lengthOf(rows, 2)
    rows.forEach((row) => {
      assert.isNull(row.enteredBy)
      assert.isNull(row.finalStatus)
    })
  })
})

/**
 * Vrais commits (deux requêtes qui se disputent le verrou de la séance) :
 * pas de transaction globale, on vide les tables avant et après chaque test.
 */
test.group('PUT /api/seances/:id/roll-call : concurrence', (group) => {
  group.each.setup(truncateAllTables)
  group.each.teardown(truncateAllTables)
  group.each.setup(() => limiter.clear())
})
