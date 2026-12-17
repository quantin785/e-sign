import { useEffect, useState } from 'react'
import { ApiError, HTTP_STATUS } from '../api/client'
import { createQr, getCurrentQr } from '../api/seanceLive'
import type { QrDisplay } from '../api/seanceLive'

/** Marge après la fin de la fenêtre avant de demander le code suivant (le serveur a bien changé de code). */
const QR_REFRESH_MARGIN_MS = 500
/** Délai avant un nouvel essai quand le serveur ne répond pas. */
const QR_RETRY_DELAY_MS = 5000
const ONE_SECOND_MS = 1000
const GENERIC_ERROR_MESSAGE = 'Une erreur est survenue. Réessayez.'

export type RotatingQr = {
  /** Dernier code reçu (`null` pendant le chargement ou après une erreur). */
  qr: QrDisplay | null
  /** Compte à rebours affiché, recalé sur la valeur du serveur à chaque réponse. */
  secondsRemaining: number
  error: string | null
  isLoading: boolean
}

/**
 * QR tournant d'une séance, pour la page du projecteur.
 * Affiche le QR une fois (`POST`), puis redemande le code courant (`GET`) à chaque nouvelle fenêtre.
 * Le moment du rafraîchissement vient du serveur (`secondsRemaining`), pas de l'horloge du PC.
 * S'arrête sur un refus de l'API (403, 404, 409…) ; réessaie toutes les 5 s si le serveur ne répond pas.
 */
export function useRotatingQr(seanceId: number): RotatingQr {
  const [qr, setQr] = useState<QrDisplay | null>(null)
  const [secondsRemaining, setSecondsRemaining] = useState(0)
  const [failure, setFailure] = useState<{ seanceId: number; message: string } | null>(null)

  useEffect(() => {
    let isActive = true
    let refreshTimer: ReturnType<typeof setTimeout> | undefined
    let countdownTimer: ReturnType<typeof setInterval> | undefined

    function stopTimers() {
      clearTimeout(refreshTimer)
      clearInterval(countdownTimer)
    }

    async function load(request: () => Promise<QrDisplay>) {
      try {
        const display = await request()
        if (isActive) showDisplay(display)
      } catch (caught) {
        if (isActive) showError(caught, request)
      }
    }

    function showDisplay(display: QrDisplay) {
      stopTimers()
      setQr(display)
      setFailure(null)
      setSecondsRemaining(display.secondsRemaining)
      countdownTimer = setInterval(() => {
        setSecondsRemaining((seconds) => Math.max(seconds - 1, 0))
      }, ONE_SECOND_MS)
      const delay = display.secondsRemaining * ONE_SECOND_MS + QR_REFRESH_MARGIN_MS
      refreshTimer = setTimeout(() => load(() => getCurrentQr(seanceId)), delay)
    }

    function showError(caught: unknown, request: () => Promise<QrDisplay>) {
      stopTimers()
      // Un code périmé ne doit pas rester affiché : on masque le QR tant qu'il n'est pas rechargé.
      setQr(null)
      setFailure({
        seanceId,
        message: caught instanceof ApiError ? caught.message : GENERIC_ERROR_MESSAGE,
      })
      if (isTemporaryError(caught)) refreshTimer = setTimeout(() => load(request), QR_RETRY_DELAY_MS)
    }

    load(() => createQr(seanceId))

    return () => {
      isActive = false
      stopTimers()
    }
  }, [seanceId])

  // Juste après un changement d'id, on n'expose ni le QR ni l'erreur de la séance précédente.
  const currentQr = qr?.seanceId === seanceId ? qr : null
  const error = failure?.seanceId === seanceId ? failure.message : null
  return { qr: currentQr, secondsRemaining, error, isLoading: currentQr === null && error === null }
}

/** Serveur injoignable (statut 0) ou en panne (5xx) : on réessaie. Un refus (4xx) est définitif. */
function isTemporaryError(caught: unknown) {
  if (!(caught instanceof ApiError)) return false
  return caught.status === HTTP_STATUS.NETWORK_ERROR || caught.status >= HTTP_STATUS.SERVER_ERROR
}
