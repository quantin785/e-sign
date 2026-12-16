import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { ClassroomFactory } from '#database/factories/classroom_factory'
import { SeanceFactory } from '#database/factories/seance_factory'

test.group('Admin — séances ESIGN-11', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('F1 — GET /api/admin/seances liste les séances pour un admin', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()

    const response = await client.get('/api/admin/seances').loginAs(admin)

    response.assertStatus(200)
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

    const response = await client.post('/api/admin/seances').json({
      title: 'Séance test',
      classroomId: classroom.id,
      trainerId: trainer.id,
      startsAt: '2026-12-17T09:00:00+01:00',
      endsAt: '2026-12-17T11:00:00+01:00',
      location: 'Salle 101',
    }).loginAs(admin)

    response.assertStatus(201)
  })

  test('F12 — DELETE OPEN/CLOSED est refusé', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()
    const trainer = await UserFactory.apply('trainer').create()
    const classroom = await ClassroomFactory.create()
    const openSeance = await SeanceFactory.merge({ classroomId: classroom.id, trainerId: trainer.id, status: 'OPEN' }).create()
    const closedSeance = await SeanceFactory.merge({ classroomId: classroom.id, trainerId: trainer.id, status: 'CLOSED', closedAt: new Date() }).create()

    const openResponse = await client.delete(`/api/admin/seances/${openSeance.id}`).loginAs(admin)
    const closedResponse = await client.delete(`/api/admin/seances/${closedSeance.id}`).loginAs(admin)

    openResponse.assertStatus(422)
    closedResponse.assertStatus(422)
  })
})
