import vine from '@vinejs/vine'

export const adminSeanceValidator = vine.create({
  title: vine.string().trim().minLength(1).maxLength(150),
  classroomId: vine.number().positive(),
  trainerId: vine.number().positive(),
  startsAt: vine.string().trim(),
  endsAt: vine.string().trim(),
  location: vine.string().trim().minLength(1).maxLength(150),
})

export const adminSeanceQueryValidator = vine.create({
  date: vine.string().optional(),
  classroomId: vine.number().optional(),
  trainerId: vine.number().optional(),
  status: vine.enum(['PLANNED', 'OPEN', 'CLOSED']).optional(),
})
