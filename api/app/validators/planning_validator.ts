import { DateTime } from 'luxon'
import vine from '@vinejs/vine'

const isValidPlanningDate = vine.createRule((value, _, field) => {
  if (typeof value !== 'string') {
    throw new Error('La date doit être une chaîne ISO valide.')
  }

  const date = DateTime.fromISO(value, { zone: 'utc', setZone: true })
  if (!date.isValid) {
    throw new Error('La date doit être une chaîne ISO valide.')
  }

  if (field.name !== 'to') return value

  const fromValue = field.parent.from
  if (typeof fromValue !== 'string') return value

  const from = DateTime.fromISO(fromValue, { zone: 'utc', setZone: true })
  if (from.isValid && date < from) {
    throw new Error('La date de fin doit être après ou égale à la date de début.')
  }

  return value
})

export const planningQueryValidator = vine.create({
  from: vine.string().use(isValidPlanningDate()).optional(),
  to: vine.string().use(isValidPlanningDate()).optional(),
})
