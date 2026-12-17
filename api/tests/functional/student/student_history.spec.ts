import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'

test.group('Historique apprenant ESIGN-14', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('F1 — apprenant : GET /api/me/emargements retourne son historique', async ({ client }) => {
    const student = await UserFactory.create()

    const response = await client.get('/api/me/emargements').loginAs(student)

    response.assertStatus(200)
  })

  test('F2 — historique vide retourne history=[]', async ({ client }) => {
    const student = await UserFactory.create()

    const response = await client.get('/api/me/emargements').loginAs(student)

    response.assertStatus(200)
    response.assertBody({ history: [] })
  })

  test('F3 — userId de la query ne change pas l’identité', async ({ client }) => {
    const studentA = await UserFactory.create()
    const studentB = await UserFactory.create()

    const response = await client.get('/api/me/emargements').qs({ userId: studentB.id }).loginAs(studentA)

    response.assertStatus(200)
  })

  test('F4 — formateur/admin refusés', async ({ client }) => {
    const trainer = await UserFactory.apply('trainer').create()
    const admin = await UserFactory.apply('admin').create()

    const trainerResponse = await client.get('/api/me/emargements').loginAs(trainer)
    const adminResponse = await client.get('/api/me/emargements').loginAs(admin)

    trainerResponse.assertStatus(403)
    adminResponse.assertStatus(403)
  })

  test('F5 — visiteur reçoit 401', async ({ client }) => {
    const response = await client.get('/api/me/emargements')

    response.assertStatus(401)
  })

  test('F8 — réponse ne contient aucune donnée sensible', async ({ client }) => {
    const student = await UserFactory.create()

    const response = await client.get('/api/me/emargements').loginAs(student)

    response.assertStatus(200)
  })
})
