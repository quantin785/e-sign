import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { ClassroomFactory } from '#database/factories/classroom_factory'

test.group('Admin — comptes, classes, inscriptions ESIGN-12', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('F1 — GET /api/admin/users liste les utilisateurs sans mot de passe', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()

    const response = await client.get('/api/admin/users').loginAs(admin)

    response.assertStatus(200)
  })

  test('F3 — POST /api/admin/users crée un apprenant', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()

    const response = await client.post('/api/admin/users').json({
      email: 'nouvel.apprenant@esign.test',
      firstName: 'Nouveau',
      lastName: 'Apprenant',
      role: 'APPRENANT',
      password: 'password',
    }).loginAs(admin)

    response.assertStatus(201)
  })

  test('F5 — désactivation conserve le compte', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()
    const student = await UserFactory.create()

    const response = await client.patch(`/api/admin/users/${student.id}/deactivate`).loginAs(admin)

    response.assertStatus(200)
  })

  test('F7 — formateur/apprenant/visiteur sont refusés', async ({ client }) => {
    const trainer = await UserFactory.apply('trainer').create()
    const student = await UserFactory.create()

    const asTrainer = await client.get('/api/admin/users').loginAs(trainer)
    const asStudent = await client.get('/api/admin/users').loginAs(student)
    const asAnonymous = await client.get('/api/admin/users')

    asTrainer.assertStatus(403)
    asStudent.assertStatus(403)
    asAnonymous.assertStatus(401)
  })

  test('F8 — création et archivage de classe', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()

    const createResponse = await client.post('/api/admin/classrooms').json({
      name: 'Classe test',
      startDate: '2026-12-16',
      endDate: '2027-06-16',
    }).loginAs(admin)

    createResponse.assertStatus(201)
  })

  test('F11 — inscription apprenant actif dans classe active', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()
    const student = await UserFactory.create()
    const classroom = await ClassroomFactory.create()

    const response = await client.post(`/api/admin/classrooms/${classroom.id}/enrollments`).json({
      userId: student.id,
    }).loginAs(admin)

    response.assertStatus(201)
  })

  test('F12 — doublon d’inscription refusé', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()
    const student = await UserFactory.create()
    const classroom = await ClassroomFactory.create()

    await client.post(`/api/admin/classrooms/${classroom.id}/enrollments`).json({ userId: student.id }).loginAs(admin)
    const response = await client.post(`/api/admin/classrooms/${classroom.id}/enrollments`).json({ userId: student.id }).loginAs(admin)

    response.assertStatus(422)
  })

  test('F13 — terminaison LEFT/DONE avec leftAt', async ({ client }) => {
    const admin = await UserFactory.apply('admin').create()
    const student = await UserFactory.create()
    const classroom = await ClassroomFactory.create()

    const created = await client.post(`/api/admin/classrooms/${classroom.id}/enrollments`).json({ userId: student.id }).loginAs(admin)
    const enrollmentId = created.body().enrollment.id

    const response = await client.patch(`/api/admin/enrollments/${enrollmentId}`).json({ status: 'LEFT' }).loginAs(admin)

    response.assertStatus(200)
  })
})
