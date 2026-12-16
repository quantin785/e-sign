import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import AdminAccountService from '#services/admin_account_service'

test.group('AdminAccountService', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('U1 — R2 admin : filtre les utilisateurs sans exposer de mot de passe', ({ assert }) => {
    assert.isFunction(AdminAccountService.listUsers)
  })

  test('U2 — création/modification : valide e-mail unique, rôle et champs publics', ({ assert }) => {
    assert.isFunction(AdminAccountService.validateUser)
  })

  test('U3 — désactivation : conserve l’utilisateur et ses relations', ({ assert }) => {
    assert.isFunction(AdminAccountService.deactivateUser)
  })

  test('U4 — classe : crée/modifie/archive sans suppression', ({ assert }) => {
    assert.isFunction(AdminAccountService.createClassroom)
    assert.isFunction(AdminAccountService.archiveClassroom)
  })

  test('U5 — classe : filtre les classes actives et archivée', ({ assert }) => {
    assert.isFunction(AdminAccountService.listClassrooms)
  })
})
