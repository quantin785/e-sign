/**
 * Appels de la zone A (séance en direct) : l'appel, sa validation et le QR tournant.
 * Les types de cette page sont propres à la zone A, donc déclarés ici (pas dans `types.ts`).
 */
import { Transmit } from '@adonisjs/transmit-client'
import { apiGet, apiPost, apiPut } from './client'
import type { AttendanceStatus, Seance } from './types'

export type RollCallStudent = {
  id: number
  firstName: string
  lastName: string
  /** `null` : pas encore de statut enregistré. */
  status: AttendanceStatus | null
}

export type RollCall = {
  seance: Seance
  /** Inscrits actifs, triés par nom puis prénom. */
  students: RollCallStudent[]
  /** Calculé par le serveur : droit d'agir, séance non clôturée, appel non validé. */
  isEditable: boolean
}

export type RollCallEntry = { studentId: number; status: AttendanceStatus }

/** `GET /seances/:id/roll-call` : la séance, ses inscrits et les statuts déjà enregistrés. */
export function getRollCall(seanceId: number) {
  return apiGet<RollCall>(`/seances/${seanceId}/roll-call`)
}

/** `PUT /seances/:id/roll-call` : enregistre les statuts reçus (brouillon possible). */
export function updateRollCall(seanceId: number, entries: RollCallEntry[]) {
  return apiPut<RollCall>(`/seances/${seanceId}/roll-call`, { entries })
}

/** `POST /seances/:id/roll-call/validate` : valide l'appel (une seule fois). */
export function validateRollCall(seanceId: number) {
  return apiPost<RollCall>(`/seances/${seanceId}/roll-call/validate`)
}

/** Ce qu'il faut pour afficher le QR au tableau (le secret du QR ne quitte jamais le serveur). */
export type QrDisplay = {
  seanceId: number
  /** Code de la fenêtre courante. */
  code: string
  /** Chemin à encoder dans le QR, ex. `/scan?seance=12&code=…` (le front ajoute l'origine). */
  scanPath: string
  /** Durée d'un code, en secondes. */
  rotationSeconds: number
  /** Secondes avant le prochain code, calculées par le serveur (1 à `rotationSeconds`). */
  secondsRemaining: number
  /** Fin de validité du QR (fin de la séance), en ISO. */
  expiresAt: string
}

/** `POST /seances/:id/qr` : affiche le QR de la séance (le crée la première fois) et renvoie le code courant. */
export function createQr(seanceId: number) {
  return apiPost<QrDisplay>(`/seances/${seanceId}/qr`)
}

/** `GET /seances/:id/qr/current` : code courant d'un QR déjà affiché. */
export function getCurrentQr(seanceId: number) {
  return apiGet<QrDisplay>(`/seances/${seanceId}/qr/current`)
}

/** Motifs d'un scan refusé, signalés au formateur (vérifications 3 à 5 du scan). */
export type ScanRefusalReason =
  | 'SEANCE_CLOSED'
  | 'SIGNATURE_NOT_OPEN'
  | 'NOT_ENROLLED'
  | 'NOT_MARKED_PRESENT'

/** Une ligne du suivi : l'appel (`status`) et la signature (`signedAt`, `method`). */
export type LiveStudent = {
  id: number
  firstName: string
  lastName: string
  status: AttendanceStatus | null
  signedAt: string | null
  method: 'QR' | 'MANUAL' | null
}

/** État complet du suivi : la séance et ses inscrits actifs, triés par nom. */
export type SeanceLive = { seance: Seance; students: LiveStudent[] }

/** Événements reçus en direct (liste blanche de l'API : ni nom, ni signature, ni IP). */
export type SeanceLiveEvent =
  | { type: 'SIGNED'; studentId: number; signedAt: string; method: 'QR' | 'MANUAL' }
  | { type: 'SCAN_REFUSED'; studentId: number; reason: ScanRefusalReason; refusedAt: string }

/** `GET /seances/:id/live` : état complet, à charger à chaque (ré)abonnement au flux. */
export function getSeanceLive(seanceId: number) {
  return apiGet<SeanceLive>(`/seances/${seanceId}/live`)
}

/**
 * `GET /seances/:id/signatures/:studentId` : image de la signature d'un apprenant (data URL PNG).
 * Chargée à la demande : l'image ne passe jamais par le flux en direct ni par `GET /live`.
 */
export function getSignature(seanceId: number, studentId: number) {
  return apiGet<{ signature: string }>(`/seances/${seanceId}/signatures/${studentId}`)
}

/** Ce que le suivi veut savoir du flux en direct. */
export type SeanceLiveHandlers = {
  onEvent: (event: SeanceLiveEvent) => void
  /** Abonnement confirmé : le premier, puis chaque réabonnement après une coupure. */
  onSubscribed: () => void
  /** Le serveur refuse le canal (réponse 400 : ce n'est pas la séance de l'utilisateur). */
  onDenied: () => void
  /** Une tentative de reconnexion commence. */
  onConnectionChange: () => void
  /** Les tentatives de reconnexion ont toutes échoué, ou l'abonnement a échoué pour une autre raison qu'un refus. */
  onConnectionLost: () => void
}

/** Statut que Transmit renvoie quand le canal est refusé par `canFollowSeance`. */
const ACCESS_DENIED_STATUS = 400

/**
 * Identifiant aléatoire (format UUID v4) de la connexion Transmit.
 * Le client Transmit utilise par défaut `crypto.randomUUID`, absent hors contexte sécurisé
 * (page ouverte en http sur une IP du réseau local, ex. démo sur téléphone) :
 * `crypto.getRandomValues` existe partout et reste imprévisible.
 */
export function createConnectionId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // variante RFC 4122
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Ouvre le flux SSE de la séance (canal `seances/:id`) et s'abonne.
 * Le client Transmit envoie le cookie de session et le jeton CSRF tout seul.
 *
 * @returns une fonction de nettoyage : désabonne et ferme le flux (sans effet au second appel)
 */
export function subscribeToSeanceLive(seanceId: number, handlers: SeanceLiveHandlers) {
  const channel = `seances/${seanceId}`
  let isClosed = false

  const transmit = new Transmit({
    baseUrl: window.location.origin,
    uidGenerator: createConnectionId,
    onSubscription: (subscribedChannel) => {
      if (!isClosed && subscribedChannel === channel) handlers.onSubscribed()
    },
    // Seul un 400 est un refus d'accès. Un 401 (session), 403 (jeton CSRF), 5xx ou une panne
    // réseau peuvent passer : on laisse alors le formateur réessayer.
    onSubscribeFailed: (response) => {
      if (isClosed) return
      if (response.status === ACCESS_DENIED_STATUS) handlers.onDenied()
      else handlers.onConnectionLost()
    },
    onReconnectAttempt: () => {
      if (!isClosed) handlers.onConnectionChange()
    },
    onReconnectFailed: () => {
      if (!isClosed) handlers.onConnectionLost()
    },
  })

  const subscription = transmit.subscription(channel)
  subscription.onMessage<SeanceLiveEvent>((event) => {
    if (!isClosed) handlers.onEvent(event)
  })
  // `create()` ne rejette jamais : le client Transmit avale les erreurs réseau. Si l'abonnement
  // ne se confirme pas, c'est le délai de garde du hook qui prend le relais.
  void subscription.create()

  return () => {
    if (isClosed) return
    isClosed = true
    subscription.delete().catch(() => {})
    transmit.close()
  }
}
