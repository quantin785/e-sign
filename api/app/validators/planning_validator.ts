import vine from '@vinejs/vine'

export const planningQueryValidator = vine.create({
  from: vine.string().optional(),
  to: vine.string().optional(),
})
