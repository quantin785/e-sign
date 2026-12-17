/**
 * Appels de la zone A côté apprenant : scan du QR, puis signature.
 * Aucun `userId` n'est envoyé : le serveur prend l'apprenant de la session.
 */
import { apiPost } from './client'
import type { Emargement, Seance } from './types'

/** Réponse de `POST /scan` : la séance et la fin de validité de l'autorisation de signer. */
export type ScanResult = {
  seance: Seance
  /** L'autorisation est gardée dans la session du serveur ; le front ne reçoit que sa fin, en ISO. */
  signTicketExpiresAt: string
}

/** Réponse de `POST /seances/:id/sign` : la séance et la ligne d'émargement signée. */
export type SignResult = {
  seance: Seance
  emargement: Emargement
}

/** `POST /scan` : fait vérifier le code scanné par le serveur, qui autorise alors la signature. */
export function createSignTicket(seanceId: number, code: string) {
  return apiPost<ScanResult>('/scan', { seanceId, code })
}

/** `POST /seances/:id/sign` : envoie la signature tracée (image PNG en data URL). */
export function createSignature(seanceId: number, signature: string) {
  return apiPost<SignResult>(`/seances/${seanceId}/sign`, { signature })
}
