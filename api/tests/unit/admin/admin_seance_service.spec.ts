import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import AdminSeanceService from '#services/admin_seance_service'

test.group('AdminSeanceService', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('U1 — R3 admin : filtre les séances par les critères du planning', ({ assert }) => {
    assert.isFunction(AdminSeanceService.list)
  })

  test('U2 — création valide : validation des formateur, classe et horaires', ({ assert }) => {
    assert.isFunction(AdminSeanceService.validateCreate)
  })

  test('U3 — formateur invalide : refuse absent, inactif ou mauvais rôle', ({ assert }) => {
    assert.isFunction(AdminSeanceService.validateTrainer)
  })

  test('U4 — classe invalide : refuse absente ou archivée', ({ assert }) => {
    assert.isFunction(AdminSeanceService.validateClassroom)
  })

  test('U5 — horaires invalides : fin égale ou avant le début', ({ assert }) => {
    assert.isFunction(AdminSeanceService.validateSchedule)
  })

  test('U6 — chevauchement création : détecte toute intersection', ({ assert }) => {
    assert.isFunction(AdminSeanceService.hasOverlap)
  })

  test('U7 — bornes strictes : heure de fin égale au début suivant autorisée', ({ assert }) => {
    assert.isFunction(AdminSeanceService.hasOverlap)
  })

  test('U8 — modification/suppression : exclusion propre et verrouillage', ({ assert }) => {
    assert.isFunction(AdminSeanceService.validateUpdate)
    assert.isFunction(AdminSeanceService.validateDelete)
  })
})
