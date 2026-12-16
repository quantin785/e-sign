import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { ACCESS_DENIED, NOT_LOGGED_IN } from './auth_requests.js'

/**
 * Route de test déclarée dans tests/bootstrap.ts : middleware auth puis
 * bouncer.authorize('isAdmin'), répond 200 { ok: true }.
 */
const ADMIN_ONLY_ROUTE = '/__test/admin-only'

test.group('Droits', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('F22 — R1 admin, R6 formateur, R2 apprenant : seule l’admin passe sur une route réservée à l’admin', async ({
    client,
  }) => {
    const admin = await UserFactory.apply('admin').create()
    const trainer = await UserFactory.apply('trainer').create()
    const student = await UserFactory.create()

    const asStudent = await client.get(ADMIN_ONLY_ROUTE).loginAs(student)
    const asTrainer = await client.get(ADMIN_ONLY_ROUTE).loginAs(trainer)
    const asAdmin = await client.get(ADMIN_ONLY_ROUTE).loginAs(admin)
    const asAnonymous = await client.get(ADMIN_ONLY_ROUTE)

    asStudent.assertStatus(403)
    asStudent.assertBody(ACCESS_DENIED)
    asTrainer.assertStatus(403)
    asTrainer.assertBody(ACCESS_DENIED)
    asAdmin.assertStatus(200)
    asAdmin.assertBody({ ok: true })
    asAnonymous.assertStatus(401)
    asAnonymous.assertBody(NOT_LOGGED_IN)
  })
})
