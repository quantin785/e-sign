import { DateTime } from 'luxon'
import Seance from '#models/seance'
import User from '#models/user'
import Classroom from '#models/classroom'

const PARIS_TIME_ZONE = 'Europe/Paris'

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

/** Signale une date de filtre qui n'existe pas dans le calendrier. */
export class InvalidAdminSeanceDateError extends Error {}

/** Validation métier des séances administrées dans ESIGN-11. */
export default class AdminSeanceService {
  /** Liste les séances avec les filtres du contrat admin. */
  static async list(filters: AdminSeanceFilters) {
    const query = Seance.query().preload('classroom').preload('trainer')
    if (filters.date) {
      const date = DateTime.fromISO(filters.date, { zone: PARIS_TIME_ZONE })
      if (!date.isValid || date.toISODate() !== filters.date)
        throw new InvalidAdminSeanceDateError('La date du filtre est invalide.')
      const startOfDay = date.startOf('day').toUTC()
      const startOfNextDay = date.plus({ days: 1 }).startOf('day').toUTC()
      query
        .where('startsAt', '>=', startOfDay.toISO())
        .where('startsAt', '<', startOfNextDay.toISO())
    }
    if (filters.classroomId) query.where('classroomId', filters.classroomId)
    if (filters.trainerId) query.where('trainerId', filters.trainerId)
    if (filters.status) query.where('status', filters.status)
    query.orderBy('startsAt', 'desc')
    return query
  }

  /** Retourne les classes et formateurs actifs proposés dans les formulaires admin. */
  static async listFormOptions() {
    const [classrooms, trainers] = await Promise.all([
      Classroom.query().where('isArchived', false).orderBy('name'),
      User.query()
        .where('role', 'FORMATEUR')
        .where('isActive', true)
        .orderBy('lastName')
        .orderBy('firstName'),
    ])

    return {
      classrooms: classrooms.map(({ id, name }) => ({ id, name })),
      trainers: trainers.map(({ id, firstName, lastName }) => ({ id, firstName, lastName })),
    }
  }

  /** Retourne une séance et ses relations pour préremplir le formulaire d'édition. */
  static async findById(seanceId: number) {
    const seance = await Seance.query()
      .where('id', seanceId)
      .preload('classroom')
      .preload('trainer')
      .firstOrFail()

    return this.toApiJson(seance)
  }

  /** Valide les données communes de création et modification. */
  static async validateCreate(input: AdminSeanceInput) {
    await this.validateTrainer(input.trainerId)
    await this.validateClassroom(input.classroomId)
    const { startsAt, endsAt } = this.validateSchedule(input.startsAt, input.endsAt)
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
    const startsAt = DateTime.fromISO(startsAtValue, { zone: PARIS_TIME_ZONE }).toUTC()
    const endsAt = DateTime.fromISO(endsAtValue, { zone: PARIS_TIME_ZONE }).toUTC()
    if (!startsAt.isValid || !endsAt.isValid || endsAt <= startsAt) {
      throw new Error('L’heure de fin doit être après l’heure de début.')
    }
    return { startsAt, endsAt }
  }

  /** Retourne vrai si deux plages horaires se chevauchent strictement. */
  static hasOverlap(
    startsAt: DateTime,
    endsAt: DateTime,
    otherStartsAt: DateTime,
    otherEndsAt: DateTime
  ) {
    return startsAt < otherEndsAt && endsAt > otherStartsAt
  }

  /** Vérifie qu'une autre séance du même formateur ne couvre pas les horaires. */
  static async validateNoOverlap(
    trainerId: number,
    startsAt: DateTime,
    endsAt: DateTime,
    seanceId?: number
  ) {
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
    if (seance.status !== 'PLANNED') {
      throw new Error('Une séance ouverte ou clôturée ne peut pas être modifiée.')
    }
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
      trainer: {
        id: seance.trainer.id,
        firstName: seance.trainer.firstName,
        lastName: seance.trainer.lastName,
      },
      rollCallValidatedAt: seance.rollCallValidatedAt?.toISO() ?? null,
      closedAt: seance.closedAt?.toISO() ?? null,
    }
  }
}
