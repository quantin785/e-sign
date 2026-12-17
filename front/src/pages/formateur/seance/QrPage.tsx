import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getRollCall } from '../../../api/seanceLive'
import type { Seance } from '../../../api/types'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { LoadingIndicator } from '../../../components/ui/LoadingIndicator'
import { QrCodeImage } from '../../../components/seance/QrCodeImage'
import { QrCountdown } from '../../../components/seance/QrCountdown'
import { useRotatingQr } from '../../../hooks/useRotatingQr'
import '../../../components/seance/seance.css'
import { formatDate, formatTimeRange } from '../../../utils/dates'

const FALLBACK_TITLE = 'QR de la séance'

/** L'API Fullscreen n'existe pas partout (anciens navigateurs, certains iPhone). */
function canGoFullscreen() {
  return typeof document.documentElement.requestFullscreen === 'function'
}

function goFullscreen() {
  if (!canGoFullscreen()) return
  // Le navigateur peut refuser le plein écran : ce n'est pas grave, le QR reste affiché.
  // Certains navigateurs ne renvoient pas de promesse : Promise.resolve couvre les deux cas.
  Promise.resolve(document.documentElement.requestFullscreen()).catch(() => {})
}

/**
 * Séance affichée en titre. Si le chargement échoue, on garde `null` : la page QR fonctionne sans.
 * On ne rend la séance que si elle correspond à l'id demandé (pas celle de la page précédente).
 */
function useSeanceTitle(seanceId: number): Seance | null {
  const [loaded, setLoaded] = useState<Seance | null>(null)

  useEffect(() => {
    let isActive = true
    getRollCall(seanceId)
      .then((rollCall) => {
        if (isActive) setLoaded(rollCall.seance)
      })
      .catch(() => {})
    return () => {
      isActive = false
    }
  }, [seanceId])

  return loaded?.id === seanceId ? loaded : null
}

/**
 * Page plein écran du projecteur : le QR de la séance, qui change à chaque fenêtre.
 * Le QR encode l'URL de scan (origine de la page + chemin donné par l'API) : aucune URL en dur.
 */
export function QrPage() {
  const seanceId = Number(useParams().id)
  const { qr, secondsRemaining, error, isLoading } = useRotatingQr(seanceId)
  const seance = useSeanceTitle(seanceId)
  const rollCallPath = `/formateur/seances/${seanceId}/appel`

  return (
    <section className="qr-page">
      <p className="qr-page__links">
        <Link to={rollCallPath}>← Retour à l'appel</Link>
      </p>

      <h1>{seance?.title ?? FALLBACK_TITLE}</h1>
      {seance && (
        <p>
          {formatDate(seance.startsAt)} · {formatTimeRange(seance.startsAt, seance.endsAt)} ·{' '}
          {seance.location} · {seance.classroom.name}
        </p>
      )}

      {isLoading && <LoadingIndicator />}
      {error && <Alert tone="error">{error}</Alert>}

      {qr && (
        <>
          <QrCodeImage url={window.location.origin + qr.scanPath} />
          <QrCountdown
            secondsRemaining={secondsRemaining}
            rotationSeconds={qr.rotationSeconds}
            expiresAt={qr.expiresAt}
          />
          {canGoFullscreen() && (
            <Button variant="secondary" onClick={goFullscreen}>
              Plein écran
            </Button>
          )}
        </>
      )}
    </section>
  )
}
