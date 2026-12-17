import vine from '@vinejs/vine'

/**
 * Longueur maximale du code reçu au scan. Le vrai code fait 16 caractères :
 * la marge évite de refuser au format un code qu'il vaut mieux refuser comme « QR invalide ».
 */
export const SCAN_CODE_MAX_LENGTH = 64

/** Plus grand identifiant possible : la colonne `id` est un entier PostgreSQL de 32 bits. */
export const SEANCE_ID_MAX = 2147483647

/** Début obligatoire d'une signature : une image PNG encodée en base64 (décision D5). */
export const SIGNATURE_PREFIX = 'data:image/png;base64,'

/** Taille maximale de la signature, mesurée en caractères de la data URL (environ 100 Ko). */
export const SIGNATURE_MAX_LENGTH = 100 * 1024

/** Après le préfixe : uniquement des caractères base64, avec au plus deux `=` à la fin. */
const SIGNATURE_PATTERN = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/

/**
 * Corps de `POST /scan`. Aucun `userId` : l'apprenant vient toujours de la session.
 */
export const scanValidator = vine.create({
  seanceId: vine.number().withoutDecimals().positive().max(SEANCE_ID_MAX),
  code: vine.string().minLength(1).maxLength(SCAN_CODE_MAX_LENGTH),
})

/**
 * Corps de `POST /seances/:id/sign` : seulement la signature tracée.
 */
export const signValidator = vine.create({
  signature: vine
    .string()
    .trim()
    .startsWith(SIGNATURE_PREFIX)
    .maxLength(SIGNATURE_MAX_LENGTH)
    .regex(SIGNATURE_PATTERN),
})

/** Messages du scan : le socle n'a pas de texte français pour `withoutDecimals` et `positive`. */
const SCAN_MESSAGES: Record<string, string> = {
  'seanceId.withoutDecimals': "L'identifiant de la séance doit être un nombre entier.",
  'seanceId.positive': "L'identifiant de la séance doit être un nombre positif.",
  'seanceId.max': "Cette séance n'existe pas.",
  'code.minLength': 'Le code du QR est obligatoire.',
  'code.maxLength': "Ce QR n'est pas valide.",
}

/** Messages de la signature, compréhensibles par l'apprenant (il ne voit pas le format). */
const SIGNATURE_MESSAGES: Record<string, string> = {
  'signature.required': 'Veuillez signer dans la zone prévue.',
  'signature.startsWith': "La signature n'est pas valide. Effacez et recommencez.",
  'signature.regex': "La signature n'est pas valide. Effacez et recommencez.",
  'signature.maxLength': 'Signature trop volumineuse, effacez et recommencez.',
}

/**
 * Remplace les messages du socle par ceux de la liste, sur les règles qu'elle cite
 * (clé `champ.règle`).
 */
function useMessages(
  validator: typeof scanValidator | typeof signValidator,
  messages: Record<string, string>
) {
  const messagesOfSocle = validator.messagesProvider
  validator.messagesProvider = {
    getMessage(rawMessage, rule, field, args) {
      const message = messages[`${field.getFieldPath()}.${rule}`]
      return message ?? messagesOfSocle.getMessage(rawMessage, rule, field, args)
    },
  }
}

useMessages(scanValidator, SCAN_MESSAGES)
useMessages(signValidator, SIGNATURE_MESSAGES)
