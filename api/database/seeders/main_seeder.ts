import { DateTime } from 'luxon'
import { BaseSeeder } from '@adonisjs/lucid/seeders'
import User from '#models/user'
import Classroom from '#models/classroom'
import Enrollment from '#models/enrollment'
import Seance from '#models/seance'
import Emargement from '#models/emargement'
import EmargementCorrection from '#models/emargement_correction'

/**
 * Mot de passe de démo de tous les comptes (indiqué dans le README).
 */
const DEMO_PASSWORD = 'password'

const SEANCE_DURATION = { hours: 2 }

/**
 * S1 et S2 ont commencé il y a 10 min : elles sont « en cours » juste après le seed.
 */
const CURRENT_SEANCES_STARTED_AGO = { minutes: 10 }

/**
 * Tracé de signature minimal (image PNG de 1 × 1 pixel), au format envoyé par le front.
 */
const DEMO_SIGNATURE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

const DEMO_PHONE_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

/**
 * Adresse IP réservée à la documentation (RFC 5737) : jamais une vraie adresse.
 */
const DEMO_IP_ADDRESS = '192.0.2.10'

type DemoUsers = Awaited<ReturnType<typeof createUsers>>
type DemoClassrooms = Awaited<ReturnType<typeof createClassrooms>>

/**
 * Crée un compte de démo avec le mot de passe commun.
 */
function createUser(email: string, firstName: string, lastName: string, role: User['role']) {
  return User.create({ email, firstName, lastName, role, passwordHash: DEMO_PASSWORD })
}

/**
 * 1 admin, 2 formateurs (F1, F2), 7 apprenants dont apprenant7 désactivé.
 */
async function createUsers() {
  const students = [
    await createUser('apprenant1@esign.test', 'Léa', 'Durand', 'APPRENANT'),
    await createUser('apprenant2@esign.test', 'Hugo', 'Moreau', 'APPRENANT'),
    await createUser('apprenant3@esign.test', 'Chloé', 'Lefebvre', 'APPRENANT'),
    await createUser('apprenant4@esign.test', 'Nathan', 'Girard', 'APPRENANT'),
    await createUser('apprenant5@esign.test', 'Inès', 'Fontaine', 'APPRENANT'),
    await createUser('apprenant6@esign.test', 'Louis', 'Chevalier', 'APPRENANT'),
    await createUser('apprenant7@esign.test', 'Emma', 'Robin', 'APPRENANT'),
  ]
  // apprenant7 a quitté la formation : son compte est désactivé.
  students[6].isActive = false
  await students[6].save()

  return {
    admin: await createUser('admin@esign.test', 'Alice', 'Admin', 'ADMIN'),
    trainer1: await createUser('formateur1@esign.test', 'Claire', 'Martin', 'FORMATEUR'),
    trainer2: await createUser('formateur2@esign.test', 'Thomas', 'Bernard', 'FORMATEUR'),
    students,
  }
}

/**
 * C1 (apprenants 1 à 6 actifs, apprenant7 sorti), C2 (sans inscrit), C3 (archivée).
 */
async function createClassrooms(now: DateTime, users: DemoUsers) {
  const today = now.startOf('day')
  const c1 = await Classroom.create({
    name: 'Développeur web 2026',
    startDate: today.minus({ months: 3 }),
    endDate: today.plus({ months: 9 }),
  })
  const c2 = await Classroom.create({
    name: 'Réseaux et cybersécurité 2026',
    startDate: today.minus({ months: 2 }),
    endDate: today.plus({ months: 10 }),
  })
  const c3 = await Classroom.create({
    name: 'Développeur web 2024',
    startDate: today.minus({ years: 2 }),
    endDate: today.minus({ years: 1 }),
    isArchived: true,
  })

  const [student7, ...activeStudents] = [...users.students].reverse()
  for (const student of activeStudents.reverse()) {
    await Enrollment.create({ userId: student.id, classroomId: c1.id, enrolledAt: c1.startDate })
  }
  await Enrollment.create({
    userId: student7.id,
    classroomId: c1.id,
    status: 'LEFT',
    enrolledAt: c1.startDate,
    leftAt: now.minus({ months: 1 }),
  })

  return { c1, c2, c3 }
}

/**
 * Crée une séance de 2 h commençant à `startsAt`.
 */
function createSeance(fields: Partial<Seance> & { startsAt: DateTime }) {
  return Seance.create({ endsAt: fields.startsAt.plus(SEANCE_DURATION), ...fields })
}

/**
 * S1 (F1, C1) et S2 (F2, C2) en cours ; S3 (F1, C1) hier, clôturée ;
 * S4 (F1, C1) demain ; S5 (F1, C1) dans 7 jours.
 */
async function createSeances(now: DateTime, users: DemoUsers, classrooms: DemoClassrooms) {
  const { trainer1, trainer2 } = users
  const { c1, c2 } = classrooms
  const currentStart = now.minus(CURRENT_SEANCES_STARTED_AGO)
  const s3Start = now.minus({ days: 1 }).minus(CURRENT_SEANCES_STARTED_AGO)
  const s3End = s3Start.plus(SEANCE_DURATION)

  const s1 = await createSeance({
    trainerId: trainer1.id,
    classroomId: c1.id,
    title: 'Développement web : API REST',
    location: 'Salle 101',
    startsAt: currentStart,
  })
  const s2 = await createSeance({
    trainerId: trainer2.id,
    classroomId: c2.id,
    title: 'Sécurité des réseaux',
    location: 'Salle 204',
    startsAt: currentStart,
  })
  const s3 = await createSeance({
    trainerId: trainer1.id,
    classroomId: c1.id,
    title: 'Développement web : bases de données',
    location: 'Salle 101',
    startsAt: s3Start,
    status: 'CLOSED',
    rollCallValidatedAt: s3Start.plus({ minutes: 5 }),
    rollCallValidatedBy: trainer1.id,
    closedAt: s3End,
    // Clôturée à la main par F1 (closed_by nul = clôture automatique).
    closedBy: trainer1.id,
  })
  const s4 = await createSeance({
    trainerId: trainer1.id,
    classroomId: c1.id,
    title: 'Développement web : authentification',
    location: 'Salle 102',
    startsAt: now.plus({ days: 1 }),
  })
  const s5 = await createSeance({
    trainerId: trainer1.id,
    classroomId: c1.id,
    title: 'Développement web : tests',
    location: 'Salle 102',
    startsAt: now.plus({ days: 7 }),
  })

  return { s1, s2, s3, s4, s5 }
}

/**
 * Émargements de S3 : une ligne par cas du tableau du statut final,
 * avec une présence manuelle (apprenant1) et une correction tracée (apprenant3).
 */
async function createClosedSeanceAttendance(s3: Seance, users: DemoUsers) {
  const { trainer1, students } = users
  const startsAt = s3.startsAt
  const row = (index: number, fields: Partial<Emargement>) =>
    Emargement.create({ seanceId: s3.id, userId: students[index].id, ...fields })

  // Présent, présence saisie à la main par le formateur → PRESENT.
  await row(0, {
    status: 'PRESENT',
    finalStatus: 'PRESENT',
    method: 'MANUAL',
    manualReason: 'Téléphone déchargé',
    enteredBy: trainer1.id,
    signedAt: startsAt.plus({ minutes: 10 }),
  })
  // Présent à l'appel mais n'a pas signé → ABSENT.
  await row(1, { status: 'PRESENT', finalStatus: 'ABSENT' })
  // En retard et a signé avec le QR → LATE.
  const lateSigned = await row(2, {
    status: 'LATE',
    finalStatus: 'LATE',
    method: 'QR',
    signedAt: startsAt.plus({ minutes: 25 }),
    signature: DEMO_SIGNATURE,
    ipAddress: DEMO_IP_ADDRESS,
    userAgent: DEMO_PHONE_USER_AGENT,
  })
  // En retard mais n'a pas signé → ABSENT.
  await row(3, { status: 'LATE', finalStatus: 'ABSENT' })
  await row(4, { status: 'ABSENT', finalStatus: 'ABSENT' })
  await row(5, { status: 'EXCUSED', finalStatus: 'EXCUSED' })

  // apprenant3, arrivé après l'appel : repassé de Absent à Retard, puis il a signé.
  await EmargementCorrection.create({
    emargementId: lateSigned.id,
    field: 'status',
    oldValue: 'ABSENT',
    newValue: 'LATE',
    reason: "Arrivé après l'appel",
    changedBy: trainer1.id,
    createdAt: startsAt.plus({ minutes: 20 }),
  })
}

/**
 * Données de démo (plan.md, section 3.2), calculées à partir de l'heure du seed :
 * relancer `node ace migration:fresh --seed` avant une démo pour que S1 et S2 soient en cours.
 * Jamais en production : les mots de passe sont connus.
 */
export default class MainSeeder extends BaseSeeder {
  static environment = ['development']

  async run() {
    const now = DateTime.now()
    const users = await createUsers()
    const classrooms = await createClassrooms(now, users)
    const { s3 } = await createSeances(now, users, classrooms)
    await createClosedSeanceAttendance(s3, users)
  }
}
