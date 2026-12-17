import { useRef } from 'react'
import { Link, useParams } from 'react-router'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { LoadingIndicator } from '../../../components/ui/LoadingIndicator'
import { LiveSignatureTable } from '../../../components/seance/LiveSignatureTable'
import { QrCodeImage } from '../../../components/seance/QrCodeImage'
import { QrCountdown } from '../../../components/seance/QrCountdown'
import { useRotatingQr } from '../../../hooks/useRotatingQr'
import { countSignatures, useSeanceLive } from '../../../hooks/useSeanceLive'
import type { LiveConnection, Refusal } from '../../../hooks/useSeanceLive'
import { useSignatureImages } from '../../../hooks/useSignatureImages'
import '../../../components/seance/seance.css'
import { formatDate, formatTime, formatTimeRange } from '../../../utils/dates'

const INFO_TEXT =
  "Un apprenant marqué absent qui scanne le QR est refusé et signalé ici. S'il est bien en salle, corrigez l'appel."
const QR_HELP_TEXT =
  "À afficher au tableau. Seuls les apprenants marqués présents à l'appel peuvent signer."

/** L'API Fullscreen n'existe pas partout (anciens navigateurs, certains iPhone). */
function canGoFullscreen() {
  return typeof document.documentElement.requestFullscreen === 'function'
}

/**
 * Suivi de la séance (maquette 2.3) : le QR tournant à gauche, les signatures en direct à droite.
 * Le plein écran ne concerne que la carte du QR : on ne projette jamais la liste des noms.
 */
export function SeanceLivePage() {
  const seanceId = Number(useParams().id)
  const { live, refusals, unknownRefusals, connection, error, isLoading, retry } =
    useSeanceLive(seanceId)
  const { qr, secondsRemaining, error: qrError } = useRotatingQr(seanceId)
  const { imageOf } = useSignatureImages(seanceId, live?.students)
  const qrCardRef = useRef<HTMLElement>(null)
  const rollCallPath = `/formateur/seances/${seanceId}/appel`

  function goFullscreen() {
    // Le navigateur peut refuser le plein écran : ce n'est pas grave, le QR reste affiché.
    Promise.resolve(qrCardRef.current?.requestFullscreen()).catch(() => {})
  }

  if (error) {
    return (
      <section className="page live-page">
        <Alert tone="error">{error}</Alert>
      </section>
    )
  }
  if (isLoading || !live) {
    // Le bandeau est affiché aussi pendant le chargement : « Réessayer » reste possible si le flux ne s'ouvre pas.
    return (
      <section className="page live-page">
        <ConnectionBanner connection={connection} onRetry={retry} />
        <LoadingIndicator />
      </section>
    )
  }

  const { seance, students } = live
  const { signed, total } = countSignatures(students)

  return (
    <section className="page live-page">
      <p className="roll-call__links">
        <Link to={rollCallPath}>← Corriger l'appel</Link>
      </p>

      <header className="live-page__header">
        <div className="roll-call__title-line">
          <h1 className="page__title">{seance.title}</h1>
          <span className="roll-call__step roll-call__step--done">
            Étape 2 sur 2
            {seance.rollCallValidatedAt && ` · appel validé à ${formatTime(seance.rollCallValidatedAt)}`}
          </span>
        </div>
        <p className="page__subtitle">
          {formatDate(seance.startsAt)} · {formatTimeRange(seance.startsAt, seance.endsAt)} ·{' '}
          {seance.location}
        </p>
      </header>

      <ConnectionBanner connection={connection} onRetry={retry} />

      <div className="live-page__columns">
        <article className="live-card live-qr-card" ref={qrCardRef}>
          <h2 className="live-card__title">QR code de la séance</h2>
          <p className="live-card__help">{QR_HELP_TEXT}</p>
          {qrError && <Alert tone="error">{qrError}</Alert>}
          {qr && (
            <>
              <QrCodeImage url={window.location.origin + qr.scanPath} />
              <QrCountdown
                secondsRemaining={secondsRemaining}
                rotationSeconds={qr.rotationSeconds}
                expiresAt={qr.expiresAt}
              />
            </>
          )}
          {canGoFullscreen() && <Button onClick={goFullscreen}>Plein écran</Button>}
        </article>

        <article className="live-card live-signatures">
          <div className="live-signatures__header">
            <h2 className="live-card__title">Signatures en direct</h2>
            <p className="live-signatures__counter">
              {`${signed} / ${total} présents ont signé`}
            </p>
          </div>
          <div
            className="live-signatures__bar"
            role="progressbar"
            aria-label="Signatures reçues"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={signed}
          >
            <div
              className="live-signatures__fill"
              style={{ width: `${total === 0 ? 0 : (signed / total) * 100}%` }}
            />
          </div>

          <Alert tone="info">{INFO_TEXT}</Alert>
          {unknownRefusals.map((refusal, index) => (
            <Alert tone="error" key={`${refusal.refusedAt}-${index}`}>
              {unknownRefusalMessage(refusal)}
            </Alert>
          ))}

          <LiveSignatureTable students={students} refusals={refusals} imageOf={imageOf} />
        </article>
      </div>
    </section>
  )
}

/** Un refus d'un apprenant absent du tableau : on ne connaît pas son nom, on n'en affiche aucun. */
function unknownRefusalMessage(refusal: Refusal) {
  return `Scan refusé à ${formatTime(refusal.refusedAt)} : un apprenant non inscrit dans cette classe a tenté de signer.`
}

type ConnectionBannerProps = { connection: LiveConnection; onRetry: () => void }

const CONNECTION_MESSAGES: Record<LiveConnection, string> = {
  connected: '',
  reconnecting: 'Connexion perdue : reconnexion en cours…',
  lost: 'Connexion perdue.',
}

/**
 * Bandeau de connexion. Le paragraphe est toujours présent (vide quand tout va bien) :
 * un lecteur d'écran annonce ainsi le changement de texte.
 */
function ConnectionBanner({ connection, onRetry }: ConnectionBannerProps) {
  return (
    <div className="live-connection">
      <p className="live-connection__message" role="status">
        {CONNECTION_MESSAGES[connection]}
      </p>
      {connection === 'lost' && <Button onClick={onRetry}>Réessayer</Button>}
    </div>
  )
}
