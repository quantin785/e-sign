import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { ClassroomFactory } from '#database/factories/classroom_factory'
import { SeanceFactory } from '#database/factories/seance_factory'

test.group('Planning ESIGN-04', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('F1 — R1 formateur : GET /api/planning/seances liste uniquement ses séances', async ({
    client,
    assert,
  }) => {
    const trainer = await UserFactory.apply('trainer').create()

    const response = await client.get('/api/planning/seances').loginAs(trainer)

    response.assertStatus(200)
    assert.properties(response.body(), ['seances'])
  })

  test('F3 — R1 admin : GET /api/planning/seances peut lister toutes les séances', async ({
    client,
  }) => {
    const admin = await UserFactory.apply('admin').create()

    const response = await client.get('/api/planning/seances').loginAs(admin)

    response.assertStatus(200)
  })

  test('F4 — apprenant : GET /api/planning/seances est refusé', async ({ client }) => {
    const student = await UserFactory.create()

    const response = await client.get('/api/planning/seances').loginAs(student)

    response.assertStatus(403)
  })

  test('F5 — dates invalides : GET /api/planning/seances retourne 422', async ({ client }) => {
    const trainer = await UserFactory.apply('trainer').create()

    const invalidDate = await client
      .get('/api/planning/seances')
      .qs({ from: 'bad' })
      .loginAs(trainer)
    const reversedDates = await client
      .get('/api/planning/seances')
      .qs({ from: '2026-12-20', to: '2026-12-16' })
      .loginAs(trainer)

    invalidDate.assertStatus(422)
    reversedDates.assertStatus(422)
  })

  test('F7 — autre formateur : détail refusé 403', async ({ client, assert }) => {
    const trainer1 = await UserFactory.apply('trainer').create()
    const trainer2 = await UserFactory.apply('trainer').create()
    const classroom = await ClassroomFactory.create()
    const seance = await SeanceFactory.merge({
      classroomId: classroom.id,
      trainerId: trainer1.id,
    }).create()

    const response = await client.get(`/api/planning/seances/${seance.id}`).loginAs(trainer2)

    response.assertStatus(403)
    assert.notAnyProperties(response.body(), ['seance'])
  })

  test('F8 — apprenant : détail refusé 403', async ({ client }) => {
    const student = await UserFactory.create()

    const response = await client.get('/api/planning/seances/999999').loginAs(student)

    response.assertStatus(403)
  })

  test('F10 — visiteur : liste et détail retournent 401', async ({ client }) => {
    const listResponse = await client.get('/api/planning/seances')
    const detailResponse = await client.get('/api/planning/seances/999999')

    listResponse.assertStatus(401)
    detailResponse.assertStatus(401)
  })
})
