import { DateTime } from 'luxon'
import Seance from '#models/seance'
import Enrollment from '#models/enrollment'
import type User from '#models/user'

export type PlanningQuery = { from?: string; to?: string }

/** Filtres et données du planning réservé à la Zone B. */
export default class PlanningService {
  /** Normalise en UTC les dates ISO déjà validées par VineJS. */
  static validateDateRange(query: PlanningQuery) {
    return {
      from: query.from
        ? DateTime.fromISO(query.from, { zone: 'utc', setZone: true }).toUTC()
        : null,
      to: query.to ? DateTime.fromISO(query.to, { zone: 'utc', setZone: true }).toUTC() : null,
    }
  }

  /** Liste les séances du formateur connecté, ou toutes les séances pour un admin. */
  static async listForTrainer(user: User, query: PlanningQuery) {
    const { from, to } = this.validateDateRange(query)

    const seanceQuery = Seance.query().preload('classroom').preload('trainer')
    if (user.role === 'FORMATEUR') {
      seanceQuery.where('trainerId', user.id)
    }
    if (from) seanceQuery.where('endsAt', '>=', from.toJSDate())
    if (to) seanceQuery.where('startsAt', '<=', to.toJSDate())

    seanceQuery.orderBy('startsAt', 'asc')
    return seanceQuery
  }

  /** Charge le détail avec uniquement les inscrits ACTIVE. */
  static async getDetail(seance: Seance) {
    await seance.load('classroom')
    await seance.load('trainer')

    const activeEnrollments = await Enrollment.query()
      .where('classroomId', seance.classroomId)
      .where('status', 'ACTIVE')
      .preload('user')

    const emargements = await seance.related('emargements').query().preload('student')
    const emargementsByUserId = new Map(
      emargements.map((emargement) => [emargement.userId, emargement])
    )

    return {
      seance,
      enrollments: activeEnrollments.map((enrollment) => ({
        id: enrollment.id,
        student: {
          id: enrollment.user.id,
          firstName: enrollment.user.firstName,
          lastName: enrollment.user.lastName,
        },
        status: enrollment.status,
        emargement: emargementsByUserId.get(enrollment.userId)?.toApiJson() ?? null,
      })),
    }
  }

  /** Formate une séance pour la réponse JSON du planning. */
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

  /** Indique si le front peut proposer l'action de séance (lien vers Zone A). */
  static canAct(seance: Seance, now = DateTime.now()) {
    return seance.status !== 'CLOSED' && seance.isCurrent(now)
  }
}
