import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import Seance, { CURRENT_SEANCE_MARGIN_MINUTES } from '#models/seance'

/**
 * Heure UTC du 17 décembre 2026, jour de la séance de test.
 */
function at(time: string) {
  return DateTime.fromISO(`2026-12-17T${time}Z`)
}

/**
 * Séance non enregistrée de 09:00 à 11:00 (UTC) : isCurrent ne lit que l'instance.
 */
function buildSeance(status: 'PLANNED' | 'OPEN' | 'CLOSED' = 'PLANNED') {
  const seance = new Seance()
  seance.startsAt = at('09:00:00')
  seance.endsAt = at('11:00:00')
  seance.status = status
  return seance
}

test.group('Modèle Seance', () => {
  test('U1 — R2 formateur (séance en cours) : isCurrent(now) respecte ses 5 bornes (marge de 15 min avant le début, bornes incluses)', ({
    assert,
  }) => {
    const seance = buildSeance()

    const results = [
      seance.isCurrent(at('08:44:59')),
      seance.isCurrent(at('08:45:00')),
      seance.isCurrent(at('10:00:00')),
      seance.isCurrent(at('11:00:00')),
      seance.isCurrent(at('11:00:01')),
    ]

    assert.deepEqual(results, [false, true, true, true, false])
    assert.equal(CURRENT_SEANCE_MARGIN_MINUTES, 15)
  })

  test('U2 — R2 et R12 formateur : isCurrent ne dépend que des horaires, pas du statut', ({
    assert,
  }) => {
    const closedSeance = buildSeance('CLOSED')
    const openSeance = buildSeance('OPEN')

    const closedResults = [
      closedSeance.isCurrent(at('10:00:00')),
      closedSeance.isCurrent(at('11:00:01')),
    ]
    const openResults = [openSeance.isCurrent(at('10:00:00')), openSeance.isCurrent(at('11:00:01'))]

    // C'est la policy, pas isCurrent, qui refuse une séance clôturée.
    assert.deepEqual(closedResults, [true, false])
    assert.deepEqual(openResults, [true, false])
  })
})
