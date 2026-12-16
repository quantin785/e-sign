import { DateTime } from 'luxon'
import User from '#models/user'
import Classroom from '#models/classroom'
import Enrollment, { type EnrollmentStatus } from '#models/enrollment'

/** Gestion des inscriptions réservée à l'admin. */
export default class AdminEnrollmentService {
  static async validateEnrollment(userId: number, classroomId: number) {
    const user = await User.find(userId)
    if (!user || user.role !== 'APPRENANT' || !user.isActive) {
      throw new Error('Apprenant invalide ou désactivé.')
    }

    const classroom = await Classroom.find(classroomId)
    if (!classroom || classroom.isArchived) {
      throw new Error('Classe invalide ou archivée.')
    }

    return { user, classroom }
  }

  static async findExistingEnrollment(userId: number, classroomId: number) {
    return Enrollment.query().where('userId', userId).where('classroomId', classroomId).first()
  }

  static async createEnrollment(userId: number, classroomId: number) {
    await this.validateEnrollment(userId, classroomId)
    const existingEnrollment = await this.findExistingEnrollment(userId, classroomId)
    if (existingEnrollment) throw new Error('Cet apprenant est déjà inscrit dans cette classe.')

    return Enrollment.create({
      userId,
      classroomId,
      status: 'ACTIVE',
      enrolledAt: DateTime.now(),
      leftAt: null,
    })
  }

  static async endEnrollment(enrollment: Enrollment, status: 'LEFT' | 'DONE') {
    if (enrollment.status !== 'ACTIVE') {
      throw new Error('Cette inscription est déjà terminée.')
    }
    enrollment.status = status as EnrollmentStatus
    enrollment.leftAt = DateTime.now()
    await enrollment.save()
    return enrollment
  }

  static async reactivateEnrollment(enrollment: Enrollment) {
    if (enrollment.status !== 'ACTIVE') {
      throw new Error('Une inscription terminée ne peut pas être réactivée.')
    }
    return enrollment
  }
}
