import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { ClassroomFactory } from '#database/factories/classroom_factory'
import { SeanceFactory } from '#database/factories/seance_factory'
import { DateTime } from 'luxon'

test.group('Admin — séances ESIGN-11', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('F1 — GET /api/admin/seances liste les séances pour un admin', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()

    const response = await client.get('/api/admin/seances').loginAs(admin)

    response.assertStatus(200)
  })

  test('GET /api/admin/seance-options renvoie seulement les classes et formateurs actifs', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.apply('admin').create()
    const classroom = await ClassroomFactory.create()
    await ClassroomFactory.merge({ isArchived: true }).create()
    const trainer = await UserFactory.apply('trainer').create()
    await UserFactory.merge({ role: 'FORMATEUR', isActive: false }).create()

    const response = await client.get('/api/admin/seance-options').loginAs(admin)

    response.assertStatus(200)
    assert.deepEqual(response.body().classrooms, [{ id: classroom.id, name: classroom.name }])
    assert.deepEqual(response.body().trainers, [
      {
        id: trainer.id,
        firstName: trainer.firstName,
        lastName: trainer.lastName,
      },
    ])
  })

  test('GET /api/admin/seances/:id préremplit la séance avec ses relations', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.apply('admin').create()
    const trainer = await UserFactory.apply('trainer').create()
    const classroom = await ClassroomFactory.create()
    const seance = await SeanceFactory.merge({
      classroomId: classroom.id,
      trainerId: trainer.id,
    }).create()

    const response = await client.get(`/api/admin/seances/${seance.id}`).loginAs(admin)

    response.assertStatus(200)
    assert.equal(response.body().seance.classroom.name, classroom.name)
    assert.equal(response.body().seance.trainer.id, trainer.id)
  })

  test('GET /api/admin/seances refuse une date de filtre invalide', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()

    const response = await client.get('/api/admin/seances?date=2026-02-30').loginAs(admin)

    response.assertStatus(422)
  })

  test('F3 — droits : formateur, apprenant et visiteur sont refusés', async ({ client }) => {
    const trainer = await UserFactory.apply('trainer').create()
    const student = await UserFactory.create()

    const asTrainer = await client.get('/api/admin/seances').loginAs(trainer)
    const asStudent = await client.get('/api/admin/seances').loginAs(student)
    const asAnonymous = await client.get('/api/admin/seances')

    asTrainer.assertStatus(403)
    asStudent.assertStatus(403)
    asAnonymous.assertStatus(401)
  })

  test('F5 — POST /api/admin/seances crée une séance valide', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()
    const trainer = await UserFactory.apply('trainer').create()
    const classroom = await ClassroomFactory.create()

    const response = await client
      .post('/api/admin/seances')
      .json({
        title: 'Séance test',
        classroomId: classroom.id,
        trainerId: trainer.id,
        startsAt: '2026-12-17T09:00',
        endsAt: '2026-12-17T11:00',
        location: 'Salle 101',
      })
      .withCsrfToken()
      .loginAs(admin)

    response.assertStatus(201)
    response.assertBody({
      seance: {
        id: response.body().seance.id,
        title: 'Séance test',
        startsAt: DateTime.fromISO('2026-12-17T09:00', { zone: 'Europe/Paris' }).toUTC().toISO(),
        endsAt: DateTime.fromISO('2026-12-17T11:00', { zone: 'Europe/Paris' }).toUTC().toISO(),
        location: 'Salle 101',
        status: 'PLANNED',
        classroom: { id: classroom.id, name: classroom.name },
        trainer: { id: trainer.id, firstName: trainer.firstName, lastName: trainer.lastName },
        rollCallValidatedAt: null,
        closedAt: null,
      },
    })
  })

  test('F12 — DELETE OPEN/CLOSED est refusé', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()
    const trainer = await UserFactory.apply('trainer').create()
    const classroom = await ClassroomFactory.create()
    // Séance clôturée la veille : un formateur ne peut pas avoir deux séances qui se chevauchent.
    const yesterday = DateTime.now().minus({ days: 1 }).startOf('hour')
    const openSeance = await SeanceFactory.merge({
      classroomId: classroom.id,
      trainerId: trainer.id,
      status: 'OPEN',
    }).create()
    const closedSeance = await SeanceFactory.merge({
      classroomId: classroom.id,
      trainerId: trainer.id,
      status: 'CLOSED',
      startsAt: yesterday,
      endsAt: yesterday.plus({ hours: 2 }),
      closedAt: DateTime.now(),
    }).create()

    const openResponse = await client
      .delete(`/api/admin/seances/${openSeance.id}`)
      .withCsrfToken()
      .loginAs(admin)
    const closedResponse = await client
      .delete(`/api/admin/seances/${closedSeance.id}`)
      .withCsrfToken()
      .loginAs(admin)

    openResponse.assertStatus(422)
    closedResponse.assertStatus(422)
  })

  test('PUT /api/admin/seances refuse la modification d’une séance ouverte ou clôturée', async ({
    client,
  }) => {
    const admin = await UserFactory.apply('admin').create()
    const trainer = await UserFactory.apply('trainer').create()
    const classroom = await ClassroomFactory.create()
    // Séance clôturée la veille : un formateur ne peut pas avoir deux séances qui se chevauchent.
    const yesterday = DateTime.now().minus({ days: 1 }).startOf('hour')
    const openSeance = await SeanceFactory.merge({
      classroomId: classroom.id,
      trainerId: trainer.id,
      status: 'OPEN',
    }).create()
    const closedSeance = await SeanceFactory.merge({
      classroomId: classroom.id,
      trainerId: trainer.id,
      status: 'CLOSED',
      startsAt: yesterday,
      endsAt: yesterday.plus({ hours: 2 }),
      closedAt: DateTime.now(),
    }).create()
    const payload = {
      title: 'Séance modifiée',
      classroomId: classroom.id,
      trainerId: trainer.id,
      startsAt: '2026-12-17T09:00:00+01:00',
      endsAt: '2026-12-17T11:00:00+01:00',
      location: 'Salle 101',
    }

    const openResponse = await client
      .put(`/api/admin/seances/${openSeance.id}`)
      .json(payload)
      .withCsrfToken()
      .loginAs(admin)
    const closedResponse = await client
      .put(`/api/admin/seances/${closedSeance.id}`)
      .json(payload)
      .withCsrfToken()
      .loginAs(admin)

    openResponse.assertStatus(422)
    closedResponse.assertStatus(422)
  })
})
