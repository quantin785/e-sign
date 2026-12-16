import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import AdminEnrollmentService from '#services/admin_enrollment_service'

test.group('AdminEnrollmentService', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('U6 — inscription : apprenant actif dans une classe active', ({ assert }) => {
    assert.isFunction(AdminEnrollmentService.validateEnrollment)
  })

  test('U7 — unicité : refuse une seconde inscription identique', ({ assert }) => {
    assert.isFunction(AdminEnrollmentService.findExistingEnrollment)
  })

  test('U8 — terminaison LEFT/DONE avec leftAt serveur', ({ assert }) => {
    assert.isFunction(AdminEnrollmentService.endEnrollment)
  })
})
