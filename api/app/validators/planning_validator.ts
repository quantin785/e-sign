import { DateTime } from 'luxon'
import vine from '@vinejs/vine'

const INVALID_DATE_MESSAGE = 'La date doit être une chaîne ISO valide.'
const REVERSED_DATES_MESSAGE = 'La date de fin doit être après ou égale à la date de début.'

function parsePlanningDate(value: string): DateTime {
  return DateTime.fromISO(value, { zone: 'utc', setZone: true })
}

/**
 * Vérifie qu'une borne du planning est une date ISO valide, et que `to` n'est pas avant `from`.
 * Les erreurs sont signalées à VineJS (`field.report`) pour que l'API réponde 422, pas 500.
 */
const isValidPlanningDate = vine.createRule((value, _, field) => {
  if (typeof value !== 'string') return

  const date = parsePlanningDate(value)
  if (!date.isValid) {
    field.report(INVALID_DATE_MESSAGE, 'planningDate', field)
    return
  }

  if (field.name !== 'to') return

  const fromValue = field.parent.from
  if (typeof fromValue !== 'string') return

  const from = parsePlanningDate(fromValue)
  if (from.isValid && date < from) {
    field.report(REVERSED_DATES_MESSAGE, 'planningDateOrder', field)
  }
})

export const planningQueryValidator = vine.create({
  from: vine.string().use(isValidPlanningDate()).optional(),
  to: vine.string().use(isValidPlanningDate()).optional(),
})
