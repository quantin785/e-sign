import { test } from '@japa/runner'
import { DateTime, Settings } from 'luxon'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import Seance from '#models/seance'
import { ACCESS_DENIED, NOT_LOGGED_IN } from '../socle/auth_requests.js'
import {
  ACTIVE_STUDENT_COUNT,
  countCorrections,
  countEmargements,
  createActiveStudents,
  createAdmin,
  createClassroom,
  createSeance,
  createStudent,
  createTrainer,
  entriesFor,
  markRollCallValidated,
  markStudents,
  timesInDays,
} from '../../unit/seance_live/roll_call_fixtures.js'
import {
  NOT_FOUND,
  getRollCall,
  postValidate,
  putRollCall,
  rollCallUrl,
} from './roll_call_requests.js'

/** Séance en cours de F1 sur C1 (6 inscrits ACTIVE, 1 inscrit LEFT), plus F2, un admin et un apprenant. */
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

test.group('GET /api/seances/:id/roll-call', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('T35 — F1 sur S1 reçoit la séance, les 6 inscrits ACTIVE sans statut, sans le LEFT, isEditable true', async ({
    client,
    assert,
  }) => {
    const { trainer, seance, classroom, leftStudent } = await createScenario()

    const response = await getRollCall(client, seance.id, trainer)

    response.assertStatus(200)
    const body = response.body()
    assert.equal(body.seance.id, seance.id)
    assert.equal(body.seance.classroom.name, classroom.name)
    assert.equal(body.seance.trainer.id, trainer.id)
    assert.lengthOf(body.students, ACTIVE_STUDENT_COUNT)
    assert.notInclude(
      body.students.map((student: any) => student.id),
      leftStudent.id
    )
    body.students.forEach((student: any) => assert.isNull(student.status))
    assert.deepEqual(
      body.students.map((student: any) => student.lastName),
      ['Nom1', 'Nom2', 'Nom3', 'Nom4', 'Nom5', 'Nom6']
    )
    assert.isTrue(body.isEditable)
  })

  test('T36 — R11 formateur : la réponse ne contient ni signature, IP, user agent ni e-mail', async ({
    client,
    assert,
  }) => {
    const { trainer, seance, students } = await createScenario()
    const [signedRow] = await markStudents(seance, students, 'PRESENT')
    signedRow.merge({
      signature: 'data:image/png;base64,SIGNATURE',
      ipAddress: '203.0.113.7',
      userAgent: 'UA-SECRET',
      signedAt: DateTime.now(),
      method: 'QR',
    })
    await signedRow.save()

    const response = await getRollCall(client, seance.id, trainer)

    const rawBody = JSON.stringify(response.body())
    response.assertStatus(200)
    ;['signature', 'ipAddress', 'userAgent', 'SIGNATURE', '203.0.113.7', 'UA-SECRET'].forEach(
      (forbidden) => assert.notInclude(rawBody, forbidden)
    )
    students.forEach((student) => assert.notInclude(rawBody, student.email))
    response.body().students.forEach((student: any) => {
      assert.sameMembers(Object.keys(student), ['id', 'firstName', 'lastName', 'status'])
    })
  })

  test('T37 — lecture seule hors séance en cours : passée, à venir, clôturée → 200, isEditable false', async ({
    client,
    assert,
  }) => {
    const { trainer, classroom } = await createScenario()
    const past = await createSeance(classroom, trainer, timesInDays(-1))
    const upcoming = await createSeance(classroom, trainer, timesInDays(1))
    const closed = await createSeance(classroom, trainer, { ...timesInDays(-3), status: 'CLOSED' })

    const responses = [
      await getRollCall(client, past.id, trainer),
      await getRollCall(client, upcoming.id, trainer),
      await getRollCall(client, closed.id, trainer),
    ]

    responses.forEach((response) => {
      response.assertStatus(200)
      assert.isFalse(response.body().isEditable)
      assert.lengthOf(response.body().students, ACTIVE_STUDENT_COUNT)
    })
  })

  test('T38 — après validation : isEditable false, rollCallValidatedAt rempli, statuts affichés', async ({
    client,
    assert,
  }) => {
    const { trainer, seance, students } = await createScenario()
    await markStudents(seance, students, 'LATE')
    await markRollCallValidated(seance, trainer)

    const response = await getRollCall(client, seance.id, trainer)

    response.assertStatus(200)
    assert.isFalse(response.body().isEditable)
    assert.isNotNull(response.body().seance.rollCallValidatedAt)
    response.body().students.forEach((student: any) => assert.equal(student.status, 'LATE'))
  })

  test('T39 — admin : peut lire n’importe quelle séance', async ({ client, assert }) => {
    const { admin, trainer, classroom, seance } = await createScenario()
    const closed = await createSeance(classroom, trainer, { ...timesInDays(-3), status: 'CLOSED' })

    const onCurrent = await getRollCall(client, seance.id, admin)
    const onClosed = await getRollCall(client, closed.id, admin)

    onCurrent.assertStatus(200)
    onClosed.assertStatus(200)
    assert.isTrue(onCurrent.body().isEditable)
    assert.isFalse(onClosed.body().isEditable)
  })

  test('T40 — R1 formateur : F2 reçoit 403 sur la séance de F1, sans donnée d’apprenant', async ({
    client,
    assert,
  }) => {
    const { otherTrainer, seance, students } = await createScenario()

    const response = await getRollCall(client, seance.id, otherTrainer)

    response.assertStatus(403)
    response.assertBody(ACCESS_DENIED)
    assert.notInclude(JSON.stringify(response.body()), students[0].lastName)
  })

  test('T41 — un apprenant inscrit à C1 reçoit 403', async ({ client }) => {
    const { students, seance } = await createScenario()

    const response = await getRollCall(client, seance.id, students[0])

    response.assertStatus(403)
  })

  test('T42 — non connecté : 401', async ({ client }) => {
    const { seance } = await createScenario()

    const response = await getRollCall(client, seance.id)

    response.assertStatus(401)
    response.assertBody(NOT_LOGGED_IN)
  })

  test('T43 — séance inexistante : 404 « Ressource introuvable. »', async ({ client }) => {
    const { trainer } = await createScenario()

    const response = await getRollCall(client, 999999, trainer)

    response.assertStatus(404)
    response.assertBody(NOT_FOUND)
  })

  test('T45 — aucune écriture en GET', async ({ client, assert }) => {
    const { trainer, admin, seance } = await createScenario()
    const correctionsBefore = await countCorrections(seance.id)

    const asTrainer = await getRollCall(client, seance.id, trainer)
    const asAdmin = await getRollCall(client, seance.id, admin)
    const getOnValidate = await client.get(`${rollCallUrl(seance.id)}/validate`).loginAs(trainer)

    const savedSeance = await Seance.findOrFail(seance.id)
    asTrainer.assertStatus(200)
    asAdmin.assertStatus(200)
    assert.equal(savedSeance.status, 'PLANNED')
    assert.isNull(savedSeance.rollCallValidatedAt)
    assert.equal(await countEmargements(seance.id), 0)
    assert.equal(await countCorrections(seance.id), correctionsBefore)
    assert.include([404, 405], getOnValidate.status())
  })
})

/**
 * L'heure est figée (Settings.now de Luxon, aussi lue par le serveur de test, qui tourne
 * dans le même processus) pour tester les bornes de la séance en cours.
 */
test.group('Fenêtre « séance en cours » (isCurrent)', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => {
    const frozenNow = Date.now()
    Settings.now = () => frozenNow
    return () => {
      Settings.now = () => Date.now()
    }
  })

  /** Séance de F1 qui commence et finit à ces nombres de minutes après « maintenant ». */
  async function createSeanceBetween(startsInMinutes: number, endsInMinutes: number) {
    const trainer = await createTrainer()
    const classroom = await createClassroom()
    const students = await createActiveStudents(classroom, 1)
    const now = DateTime.now()
    const seance = await createSeance(classroom, trainer, {
      startsAt: now.plus({ minutes: startsInMinutes }),
      endsAt: now.plus({ minutes: endsInMinutes }),
    })
    return { trainer, students, seance }
  }

  test('T48 — borne basse refusée : séance qui commence dans 16 min → GET lecture seule, PUT et POST 403', async ({
    client,
    assert,
  }) => {
    const { trainer, students, seance } = await createSeanceBetween(16, 120)

    const getResponse = await getRollCall(client, seance.id, trainer)
    const putResponse = await putRollCall(
      client,
      seance.id,
      { entries: entriesFor(students, 'PRESENT') },
      trainer
    )
    const postResponse = await postValidate(client, seance.id, trainer)

    getResponse.assertStatus(200)
    assert.isFalse(getResponse.body().isEditable)
    putResponse.assertStatus(403)
    postResponse.assertStatus(403)
    assert.equal(await countEmargements(seance.id), 0)
  })
})
