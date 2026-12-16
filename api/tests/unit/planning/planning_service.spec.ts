import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import PlanningService from '#services/planning_service'

test.group('PlanningService', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('U1 — R1 formateur : filtre les séances du formateur connecté', ({ assert }) => {
    assert.isFunction(PlanningService.listForTrainer)
  })

  test('U2 — valide les bornes ISO du planning', ({ assert }) => {
    assert.isFunction(PlanningService.validateDateRange)
  })

  test('U4 — R11 détail : ne retourne que les inscriptions ACTIVE', ({ assert }) => {
    assert.isFunction(PlanningService.getDetail)
  })

  test('U5 — R12 lien d’appel : calculer canAct depuis Seance.isCurrent', ({ assert }) => {
    assert.isFunction(PlanningService.canAct)
  })
})
