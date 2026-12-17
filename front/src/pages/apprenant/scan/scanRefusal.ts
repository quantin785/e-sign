import { ApiError, HTTP_STATUS } from '../../../api/client'

/** Ce que l'écran d'erreur affiche en plus du message de l'API : un titre, et parfois une aide. */
export type ScanRefusal = { title: string; help: string | null }

const DEFAULT_TITLE = 'Signature impossible'
const TOO_MANY_ATTEMPTS_TITLE = 'Trop de tentatives'
const NOT_MARKED_PRESENT_HELP =
  'Vous êtes en salle ? Signalez-vous au formateur : il peut corriger l’appel.'

/** Refus d'une URL sans QR lisible (aucun appel à l'API). */
export const INVALID_QR_REFUSAL: ScanRefusal = { title: 'QR invalide', help: null }

/**
 * Refus connus, reconnus au début du message de l'API (api/app/services/scan/scan_errors.ts).
 * L'API ne renvoie que `message` : le front choisit le titre d'après ce texte, sans appliquer de règle.
 * Un message inconnu garde le titre par défaut : l'écran reste correct.
 */
const KNOWN_REFUSALS: { messageStart: string; refusal: ScanRefusal }[] = [
  { messageStart: "Ce QR n'est plus valide", refusal: { title: 'QR expiré', help: null } },
  { messageStart: 'Cette séance est clôturée', refusal: { title: 'Séance clôturée', help: null } },
  { messageStart: 'La séance a été clôturée', refusal: { title: 'Séance clôturée', help: null } },
  {
    messageStart: "La signature n'est pas ouverte",
    refusal: { title: 'Signature pas encore ouverte', help: null },
  },
  {
    messageStart: "Vous n'êtes pas inscrit",
    refusal: { title: "Vous n'êtes pas inscrit", help: null },
  },
  {
    messageStart: 'Votre formateur ne vous a pas marqué présent',
    refusal: { title: "Vous n'êtes pas marqué présent", help: NOT_MARKED_PRESENT_HELP },
  },
  { messageStart: 'Vous avez déjà signé', refusal: { title: 'Déjà signé', help: null } },
  {
    messageStart: 'Votre autorisation de signer a expiré',
    refusal: { title: 'Autorisation expirée', help: null },
  },
]

/** Titre et aide de l'écran d'erreur pour le message reçu de l'API. */
export function describeRefusal(message: string, error?: unknown): ScanRefusal {
  const known = KNOWN_REFUSALS.find(({ messageStart }) => message.startsWith(messageStart))
  if (known) return known.refusal

  const isTooManyAttempts = error instanceof ApiError && error.status === HTTP_STATUS.TOO_MANY_REQUESTS
  return { title: isTooManyAttempts ? TOO_MANY_ATTEMPTS_TITLE : DEFAULT_TITLE, help: null }
}
