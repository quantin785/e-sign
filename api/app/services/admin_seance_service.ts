import { DateTime } from 'luxon'
import Seance from '#models/seance'
import User from '#models/user'
import Classroom from '#models/classroom'

export type AdminSeanceInput = {
  title: string
  classroomId: number
  trainerId: number
  startsAt: string
  endsAt: string
  location: string
}

export type AdminSeanceFilters = {
  date?: string
  classroomId?: number
  trainerId?: number
  status?: 'PLANNED' | 'OPEN' | 'CLOSED'
}

/** Validation métier des séances administrées dans ESIGN-11. */
export default class AdminSeanceService {
  /** Liste les séances avec les filtres du contrat admin. */
  static async list(filters: AdminSeanceFilters) {
    const query = Seance.query().preload('classroom').preload('trainer')
    if (filters.date) {
      const date = DateTime.fromISO(filters.date)
      if (date.isValid) {
        const startOfDay = date.startOf('day')
        const endOfDay = date.endOf('day')
        query.where('startsAt', '>=', startOfDay.toISO()).where('startsAt', '<=', endOfDay.toISO())
      }
    }
    if (filters.classroomId) query.where('classroomId', filters.classroomId)
    if (filters.trainerId) query.where('trainerId', filters.trainerId)
    if (filters.status) query.where('status', filters.status)
    query.orderBy('startsAt', 'desc')
    return query
  }

  /** Valide les données communes de création et modification. */
  static async validateCreate(input: AdminSeanceInput) {
    await this.validateTrainer(input.trainerId)
    await this.validateClassroom(input.classroomId)
    const startsAt = this.validateSchedule(input.startsAt, input.endsAt)
    const endsAt = DateTime.fromISO(input.endsAt, { setZone: true })
    return { ...input, startsAt, endsAt }
  }

  /** Vérifie que le formateur existe, est actif et a le bon rôle. */
  static async validateTrainer(trainerId: number) {
    const trainer = await User.find(trainerId)
    if (!trainer || trainer.role !== 'FORMATEUR' || !trainer.isActive) {
      throw new Error('Formateur invalide ou inactif.')
    }
    return trainer
  }

  /** Vérifie que la classe existe et n'est pas archivée. */
  static async validateClassroom(classroomId: number) {
    const classroom = await Classroom.find(classroomId)
    if (!classroom || classroom.isArchived) {
      throw new Error('Classe invalide ou archivée.')
    }
    return classroom
  }

  /** Vérifie que les horaires sont valides et que la fin est après le début. */
  static validateSchedule(startsAtValue: string, endsAtValue: string) {
    const startsAt = DateTime.fromISO(startsAtValue, { setZone: true })
    const endsAt = DateTime.fromISO(endsAtValue, { setZone: true })
    if (!startsAt.isValid || !endsAt.isValid || endsAt <= startsAt) {
      throw new Error('L’heure de fin doit être après l’heure de début.')
    }
    return startsAt
  }

  /** Retourne vrai si deux plages horaires se chevauchent strictement. */
  static hasOverlap(startsAt: DateTime, endsAt: DateTime, otherStartsAt: DateTime, otherEndsAt: DateTime) {
    return startsAt < otherEndsAt && endsAt > otherStartsAt
  }

  /** Vérifie qu'une autre séance du même formateur ne couvre pas les horaires. */
  static async validateNoOverlap(trainerId: number, startsAt: DateTime, endsAt: DateTime, seanceId?: number) {
    const query = Seance.query().where('trainerId', trainerId)
    if (seanceId) query.whereNot('id', seanceId)
    const seances = await query

    const hasConflict = seances.some((seance) =>
      this.hasOverlap(startsAt, endsAt, seance.startsAt, seance.endsAt)
    )
    if (hasConflict) {
      throw new Error('Ce formateur a déjà une séance sur ces horaires.')
    }
  }

  /** Valide une modification sans prendre les champs hors contrat ni se comparer soi-même. */
  static async validateUpdate(seance: Seance, input: AdminSeanceInput) {
    const data = await this.validateCreate(input)
    await this.validateNoOverlap(input.trainerId, data.startsAt, data.endsAt, seance.id)
    return data
  }

  /** Refuse la suppression d'une séance OPEN ou CLOSED. */
  static validateDelete(seance: Seance) {
    if (seance.status === 'OPEN' || seance.status === 'CLOSED') {
      throw new Error('Une séance ouverte ou clôturée ne peut pas être supprimée.')
    }
  }

  /** Formate une séance pour le contrat ESIGN-11. */
  static toApiJson(seance: Seance) {
    return {
      id: seance.id,
      title: seance.title,
      startsAt: seance.startsAt.toISO(),
      endsAt: seance.endsAt.toISO(),
      location: seance.location,
      status: seance.status,
      classroom: { id: seance.classroom.id, name: seance.classroom.name },
      trainer: { id: seance.trainer.id, firstName: seance.trainer.firstName, lastName: seance.trainer.lastName },
      rollCallValidatedAt: seance.rollCallValidatedAt?.toISO() ?? null,
      closedAt: seance.closedAt?.toISO() ?? null,
    }
  }
}
