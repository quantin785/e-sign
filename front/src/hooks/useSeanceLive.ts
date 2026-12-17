import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { getSeanceLive, subscribeToSeanceLive } from '../api/seanceLive'
import type { AttendanceStatus } from '../api/types'
import type { LiveStudent, ScanRefusalReason, SeanceLive, SeanceLiveEvent } from '../api/seanceLive'

const ACCESS_DENIED_MESSAGE = "Vous n'avez pas accès au suivi de cette séance."
const GENERIC_ERROR_MESSAGE = 'Une erreur est survenue. Réessayez.'
/** Si l'abonnement au flux n'est pas confirmé après ce délai, on propose « Réessayer ». */
const SUBSCRIPTION_TIMEOUT_MS = 10_000

export type LiveConnection = 'connected' | 'reconnecting' | 'lost'

/** Dernier scan refusé reçu pour un apprenant. */
export type Refusal = { reason: ScanRefusalReason; refusedAt: string }

/** Ce que la page affiche : l'état de l'API, auquel on applique les événements reçus. */
export type LiveView = {
  live: SeanceLive
  /** Dernier refus par apprenant du tableau. */
  refusals: Map<number, Refusal>
  /** Refus d'un apprenant absent du tableau (non inscrit) : on ne connaît pas son nom. */
  unknownRefusals: Refusal[]
}

/**
 * Applique un événement reçu en direct. Fonction pure : renvoie un nouvel état.
 * Une signature remplace le refus de l'apprenant ; un refus ne change pas la ligne.
 */
export function applyLiveEvent(view: LiveView, event: SeanceLiveEvent): LiveView {
  const isInTable = view.live.students.some((student) => student.id === event.studentId)

  if (event.type === 'SIGNED') {
    if (!isInTable) return view
    const refusals = new Map(view.refusals)
    refusals.delete(event.studentId)
    const students = view.live.students.map((student) =>
      student.id === event.studentId
        ? { ...student, signedAt: event.signedAt, method: event.method }
        : student
    )
    return { ...view, live: { ...view.live, students }, refusals }
  }

  const refusal = { reason: event.reason, refusedAt: event.refusedAt }
  if (!isInTable) return { ...view, unknownRefusals: [...view.unknownRefusals, refusal] }
  return { ...view, refusals: new Map(view.refusals).set(event.studentId, refusal) }
}

/**
 * Statuts d'appel qui autorisent la signature : Présent ou Retard.
 * Simple affichage : le serveur décide seul qui peut signer.
 */
export function isSignableStatus(status: AttendanceStatus | null) {
  return status === 'PRESENT' || status === 'LATE'
}

/**
 * Compteur « X / Y présents ont signé » : Y = lignes Présent ou Retard, X = celles qui ont signé.
 */
export function countSignatures(students: LiveStudent[]) {
  const signable = students.filter((student) => isSignableStatus(student.status))
  return { signed: signable.filter((student) => student.signedAt !== null).length, total: signable.length }
}

/**
 * Construit l'état affiché après un rechargement : la réponse de l'API, les refus déjà reçus
 * (ils ne sont pas en base) et, par-dessus, les événements arrivés pendant le chargement.
 * Les refus d'une autre séance sont abandonnés. Fonction pure.
 */
export function mergeReloadedState(
  previous: LiveView | null,
  live: SeanceLive,
  events: SeanceLiveEvent[]
): LiveView {
  const kept = previous?.live.seance.id === live.seance.id ? previous : null
  const base = { live, refusals: kept?.refusals ?? new Map(), unknownRefusals: kept?.unknownRefusals ?? [] }
  return events.reduce(applyLiveEvent, base)
}

function messageOf(caught: unknown) {
  return caught instanceof ApiError ? caught.message : GENERIC_ERROR_MESSAGE
}

/**
 * Suivi en direct d'une séance : état complet de l'API + événements du flux SSE.
 *
 * L'état est chargé dès le montage, sans attendre le flux : si le flux ne s'ouvre pas, la page
 * s'affiche quand même et propose « Réessayer ». Après une perte de connexion, chaque abonnement
 * confirmé recharge l'état (les signatures faites pendant la coupure sont en base). Les événements
 * reçus pendant un chargement sont mis de côté, puis réappliqués par-dessus la réponse.
 */
export function useSeanceLive(seanceId: number) {
  const [view, setView] = useState<LiveView | null>(null)
  const [failure, setFailure] = useState<{ seanceId: number; message: string } | null>(null)
  // Gardée avec l'id de séance : changer de séance repart de « connecté ».
  const [connectionState, setConnectionState] = useState<{ seanceId: number; value: LiveConnection } | null>(null)
  const [connectionCount, setConnectionCount] = useState(0)

  useEffect(() => {
    let isActive = true
    let latestRequest = 0
    // Les événements sont gardés tant que la première réponse n'est pas arrivée ; `null` : appliqués tout de suite.
    let bufferedEvents: SeanceLiveEvent[] | null = []
    // Vrai dès qu'un abonnement a déjà eu lieu ou que la connexion a été interrompue.
    let shouldReloadOnSubscribe = false
    let subscriptionTimer: ReturnType<typeof setTimeout> | undefined

    function setConnection(value: LiveConnection) {
      setConnectionState({ seanceId, value })
    }

    function fail(message: string) {
      setFailure({ seanceId, message })
    }

    function markInterrupted(value: LiveConnection) {
      shouldReloadOnSubscribe = true
      setConnection(value)
    }

    async function reload() {
      const request = ++latestRequest
      bufferedEvents ??= []
      try {
        const live = await getSeanceLive(seanceId)
        if (!isActive || request !== latestRequest) return
        const events = bufferedEvents ?? []
        bufferedEvents = null
        setView((previous) => mergeReloadedState(previous, live, events))
        setFailure(null)
      } catch (caught) {
        if (!isActive || request !== latestRequest) return
        bufferedEvents = null
        fail(messageOf(caught))
      }
    }

    function receive(event: SeanceLiveEvent) {
      if (bufferedEvents) bufferedEvents.push(event)
      else setView((previous) => (previous ? applyLiveEvent(previous, event) : previous))
    }

    function onSubscribed() {
      clearTimeout(subscriptionTimer)
      setConnection('connected')
      // Le premier abonnement ne recharge pas : l'état vient d'être chargé au montage.
      // Limite assumée : une signature faite entre ce chargement et la confirmation du flux
      // (en général < 200 ms, et le QR de cette page n'est affiché qu'après le chargement)
      // n'apparaît qu'à la reconnexion suivante. Elle est bien enregistrée en base.
      if (shouldReloadOnSubscribe) void reload()
      shouldReloadOnSubscribe = true
    }

    const stop = subscribeToSeanceLive(seanceId, {
      onEvent: receive,
      onSubscribed,
      onDenied: () => {
        clearTimeout(subscriptionTimer)
        fail(ACCESS_DENIED_MESSAGE)
      },
      onConnectionChange: () => markInterrupted('reconnecting'),
      onConnectionLost: () => {
        clearTimeout(subscriptionTimer)
        markInterrupted('lost')
      },
    })
    subscriptionTimer = setTimeout(() => markInterrupted('lost'), SUBSCRIPTION_TIMEOUT_MS)
    // Chargé tout de suite, sans attendre le flux : la liste s'affiche même si le flux ne s'ouvre pas.
    void reload()

    return () => {
      isActive = false
      clearTimeout(subscriptionTimer)
      stop()
    }
  }, [seanceId, connectionCount])

  /** Recrée la connexion (flux et état) après l'échec des tentatives automatiques. */
  const retry = useCallback(() => {
    setConnectionState((previous) => previous && { ...previous, value: 'reconnecting' })
    setConnectionCount((count) => count + 1)
  }, [])

  const currentView = view?.live.seance.id === seanceId ? view : null
  const error = failure?.seanceId === seanceId ? failure.message : null
  const connection = connectionState?.seanceId === seanceId ? connectionState.value : 'connected'
  return {
    live: error ? null : (currentView?.live ?? null),
    refusals: currentView?.refusals ?? new Map<number, Refusal>(),
    unknownRefusals: currentView?.unknownRefusals ?? [],
    connection,
    error,
    isLoading: currentView === null && error === null,
    retry,
  }
}
