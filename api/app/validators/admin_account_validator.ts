import vine from '@vinejs/vine'

export const adminUserCreateValidator = vine.create({
  email: vine.string().trim().email().toLowerCase(),
  firstName: vine.string().trim().minLength(1).maxLength(100),
  lastName: vine.string().trim().minLength(1).maxLength(100),
  role: vine.enum(['ADMIN', 'FORMATEUR', 'APPRENANT']),
  password: vine.string().optional().minLength(8),
})

export const adminUserUpdateValidator = vine.create({
  email: vine.string().trim().email().toLowerCase().optional(),
  firstName: vine.string().trim().minLength(1).maxLength(100).optional(),
  lastName: vine.string().trim().minLength(1).maxLength(100).optional(),
  role: vine.enum(['ADMIN', 'FORMATEUR', 'APPRENANT']).optional(),
})

export const adminClassroomValidator = vine.create({
  name: vine.string().trim().minLength(1).maxLength(150),
  startDate: vine.string().trim(),
  endDate: vine.string().trim(),
  isArchived: vine.boolean().optional(),
})

export const adminEnrollmentValidator = vine.create({
  userId: vine.number().positive(),
  status: vine.enum(['ACTIVE', 'LEFT', 'DONE']).optional(),
})
