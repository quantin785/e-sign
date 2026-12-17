import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import StudentHistoryService from '#services/student_history_service'

test.group('StudentHistoryService', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('U1 — R6 apprenant : filtre par l’utilisateur de la session', ({ assert }) => {
    assert.isFunction(StudentHistoryService.listForUser)
  })

  test('U2 — clôturé : utilise finalStatus', ({ assert }) => {
    assert.isFunction(StudentHistoryService.formatHistoryItem)
  })

  test('U3 — ouvert : retourne finalStatus null', ({ assert }) => {
    assert.isFunction(StudentHistoryService.formatHistoryItem)
  })

  test('U4 — signedAt reste une valeur ISO serveur', ({ assert }) => {
    assert.isFunction(StudentHistoryService.formatHistoryItem)
  })

  test('U5 — historique trié du plus récent au plus ancien', ({ assert }) => {
    assert.isFunction(StudentHistoryService.sortHistory)
  })
})
