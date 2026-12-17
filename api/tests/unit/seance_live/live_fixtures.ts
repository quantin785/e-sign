import { PassThrough } from 'node:stream'
import { randomUUID } from 'node:crypto'
import { setImmediate } from 'node:timers/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { DateTime } from 'luxon'
import logger from '@adonisjs/core/services/logger'
import type { HttpContext } from '@adonisjs/core/http'
import transmit from '@adonisjs/transmit/services/main'
import Emargement from '#models/emargement'

/**
 * Outils communs aux tests du suivi en direct (ESIGN-08), unitaires et fonctionnels.
 * Chaque outil renvoie une fonction `restore` à donner en nettoyage (`group.each.setup`).
 */

/** Un événement publié sur un canal Transmit. */
export type Published = { channel: string; payload: any }

/**
 * Remplace `transmit.broadcast` par une fonction synchrone qui range ce qui est publié.
 * Pas d'attente : « rien n'a été publié » se vérifie sans risque de faux positif.
 * `onBroadcast` (optionnel) est appelée à chaque publication, pour observer l'état de la base à cet instant.
 */
export function stubBroadcast(onBroadcast?: () => void) {
  const calls: Published[] = []
  transmit.broadcast = ((channel: string, payload: unknown) => {
    calls.push({ channel, payload })
    onBroadcast?.()
  }) as typeof transmit.broadcast

  return {
    published: () => calls,
    /** Ce qui a été publié sur un canal précis. */
    publishedOn: (channel: string) => calls.filter((call) => call.channel === channel),
    clear: () => {
      calls.length = 0
    },
    restore: restoreBroadcast,
  }
}

/** Comme `stubBroadcast`, mais la diffusion lève une erreur (réseau SSE en panne). */
export function stubBroadcastThatThrows() {
  transmit.broadcast = (() => {
    throw new Error('SSE down')
  }) as typeof transmit.broadcast
  return { restore: restoreBroadcast }
}

/** `broadcast` est une méthode du prototype : supprimer la copie posée sur l'instance remet l'originale. */
export function restoreBroadcast() {
  delete (transmit as unknown as Record<string, unknown>).broadcast
}

/**
 * Écoute la VRAIE diffusion de Transmit (`transmit.on('broadcast')`), pour les tests de bout en bout.
 * Le hook passe par Emittery (asynchrone) : `published()` attend donc un tour de boucle avant de lire.
 */
export function listenToBroadcasts() {
  const calls: Published[] = []
  const stopListening = transmit.on('broadcast', ({ channel, payload }) => {
    calls.push({ channel, payload })
  })

  return {
    published: async () => {
      await setImmediate()
      return calls
    },
    restore: () => {
      stopListening()
    },
  }
}

/**
 * Espion de `logger.error` (même technique que `spyOnScanRefusals` pour `logger.warn`).
 * `calls()` contient les arguments de chaque appel.
 */
export function spyOnLogError() {
  const calls: unknown[][] = []
  logger.error = ((...args: unknown[]) => {
    calls.push(args)
  }) as typeof logger.error

  return {
    calls: () => calls,
    restore: restoreLogError,
  }
}

/** Remet le vrai `logger.error` (la méthode vient du prototype, on supprime donc la copie de l'instance). */
export function restoreLogError() {
  delete (logger as unknown as Record<string, unknown>).error
}

/**
 * Flux SSE factice pour un `uid` : sans flux, Transmit répond 400 à `POST /__transmit/subscribe`
 * même quand l'accès est autorisé. La réponse est un `PassThrough` que personne ne lit.
 * Renvoie `uid` et `close` (ferme le flux sans arrêter l'instance partagée de Transmit).
 */
export function createFakeStream(uid: string = randomUUID()) {
  const response = new PassThrough()
  transmit.createStream({
    uid,
    context: {} as HttpContext,
    request: {} as IncomingMessage,
    response: response as unknown as ServerResponse,
  })
  return { uid, close: () => response.destroy() }
}

/** Lit l'émargement d'un apprenant avec son apprenant et sa séance, comme le service le fournit à `publishSignature`. */
export function loadEmargement(seanceId: number, userId: number) {
  return Emargement.query()
    .where('seanceId', seanceId)
    .where('userId', userId)
    .preload('student')
    .preload('seance')
    .firstOrFail()
}

/** Instant (millisecondes) d'une date ISO renvoyée par l'API ou publiée dans un événement. */
export function isoToMillis(iso: string) {
  return DateTime.fromISO(iso).toMillis()
}
