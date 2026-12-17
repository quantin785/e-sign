import vine from '@vinejs/vine'
import { ATTENDANCE_STATUSES } from '#models/emargement'

/**
 * Nombre maximal de lignes dans un appel (une classe n'a jamais autant d'inscrits).
 */
export const MAX_ROLL_CALL_ENTRIES = 200

/**
 * Corps de `PUT /seances/:id/roll-call` : un statut par apprenant, sans doublon.
 * Seuls `studentId` et `status` sont gardés : l'auteur vient toujours de la session.
 */
export const rollCallValidator = vine.create({
  entries: vine
    .array(
      vine.object({
        studentId: vine.number().withoutDecimals().positive(),
        status: vine.enum(ATTENDANCE_STATUSES),
      })
    )
    .minLength(1)
    .maxLength(MAX_ROLL_CALL_ENTRIES)
    .distinct('studentId'),
})

/**
 * Messages propres à la liste `entries` : ceux du socle parlent de « caractères ».
 */
const ENTRIES_MESSAGES: Record<string, string> = {
  'array.minLength': "Indiquez le statut d'au moins un apprenant.",
  'array.maxLength': `L'appel ne peut pas dépasser ${MAX_ROLL_CALL_ENTRIES} lignes.`,
  'distinct': 'Un apprenant apparaît en double dans la liste.',
}

/**
 * Messages propres à l'identifiant d'un apprenant : le socle n'a pas de texte français
 * pour les règles `withoutDecimals` et `positive`.
 */
const STUDENT_ID_MESSAGES: Record<string, string> = {
  withoutDecimals: "L'identifiant de l'apprenant doit être un nombre entier.",
  positive: "L'identifiant de l'apprenant doit être un nombre positif.",
}

const messagesOfSocle = rollCallValidator.messagesProvider
rollCallValidator.messagesProvider = {
  getMessage(rawMessage, rule, field, args) {
    const isEntriesList = field.getFieldPath() === 'entries'
    if (isEntriesList && ENTRIES_MESSAGES[rule]) return ENTRIES_MESSAGES[rule]
    const isStudentId = field.name === 'studentId'
    if (isStudentId && STUDENT_ID_MESSAGES[rule]) return STUDENT_ID_MESSAGES[rule]
    return messagesOfSocle.getMessage(rawMessage, rule, field, args)
  },
}
