import { DateTime } from 'luxon'
import User from '#models/user'
import Classroom from '#models/classroom'

export type UserFilters = { search?: string; role?: 'ADMIN' | 'FORMATEUR' | 'APPRENANT'; isActive?: boolean }
export type UserInput = { email: string; firstName: string; lastName: string; role: 'ADMIN' | 'FORMATEUR' | 'APPRENANT'; password?: string }
export type ClassroomInput = { name: string; startDate: string; endDate: string; isArchived?: boolean }

/** Gestion des comptes et classes réservée à l'admin. */
export default class AdminAccountService {
  static async listUsers(filters: UserFilters) {
    const query = User.query()
    if (filters.search) {
      const search = `%${filters.search}%`
      query.where((builder) => {
        builder.whereILike('firstName', search).orWhereILike('lastName', search).orWhereILike('email', search)
      })
    }
    if (filters.role) query.where('role', filters.role)
    if (filters.isActive !== undefined) query.where('isActive', filters.isActive)
    query.orderBy('lastName', 'asc')
    return query
  }

  static async validateUser(input: Partial<UserInput>, userId?: number) {
    if (input.email) {
      const query = User.query().where('email', input.email.trim().toLowerCase())
      if (userId) query.whereNot('id', userId)
      const existingUser = await query.first()
      if (existingUser) throw new Error('Cet e-mail est déjà utilisé.')
    }
  }

  static async createUser(input: UserInput) {
    await this.validateUser(input)
    return User.create({
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      role: input.role,
      passwordHash: input.password ?? 'password',
      isActive: true,
    })
  }

  static async updateUser(user: User, input: Partial<UserInput>) {
    await this.validateUser(input, user.id)
    user.merge({
      ...(input.email ? { email: input.email } : {}),
      ...(input.firstName ? { firstName: input.firstName } : {}),
      ...(input.lastName ? { lastName: input.lastName } : {}),
      ...(input.role ? { role: input.role } : {}),
    })
    await user.save()
    return user
  }

  static async deactivateUser(user: User) {
    user.isActive = false
    await user.save()
    return user
  }

  static async listClassrooms(isArchived?: boolean) {
    const query = Classroom.query()
    if (isArchived !== undefined) query.where('isArchived', isArchived)
    query.orderBy('name', 'asc')
    return query
  }

  static async createClassroom(input: ClassroomInput) {
    const startDate = DateTime.fromISO(input.startDate)
    const endDate = DateTime.fromISO(input.endDate)
    if (!startDate.isValid || !endDate.isValid || endDate < startDate) {
      throw new Error('Les dates de la classe sont invalides.')
    }
    return Classroom.create({ name: input.name, startDate, endDate, isArchived: input.isArchived ?? false })
  }

  static async updateClassroom(classroom: Classroom, input: Partial<ClassroomInput>) {
    const startDate = input.startDate ? DateTime.fromISO(input.startDate) : classroom.startDate
    const endDate = input.endDate ? DateTime.fromISO(input.endDate) : classroom.endDate
    if (!startDate.isValid || !endDate.isValid || endDate < startDate) {
      throw new Error('Les dates de la classe sont invalides.')
    }
    classroom.merge({
      ...(input.name ? { name: input.name } : {}),
      startDate,
      endDate,
      ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
    })
    await classroom.save()
    return classroom
  }

  static async archiveClassroom(classroom: Classroom) {
    classroom.isArchived = true
    await classroom.save()
    return classroom
  }
}
