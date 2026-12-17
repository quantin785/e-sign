import { formatTime } from '../../utils/dates'

type QrCountdownProps = {
  secondsRemaining: number
  rotationSeconds: number
  /** Fin de validité du QR (ISO). */
  expiresAt: string
}

/** Compte à rebours avant le prochain code, avec sa barre, et heure de fin de validité du QR. */
export function QrCountdown({ secondsRemaining, rotationSeconds, expiresAt }: QrCountdownProps) {
  const progressPercent = (secondsRemaining / rotationSeconds) * 100

  return (
    <div className="qr-countdown">
      <p className="qr-countdown__label">Nouveau code dans {secondsRemaining} s</p>
      <div
        className="qr-countdown__bar"
        role="progressbar"
        aria-label="Temps avant le prochain code"
        aria-valuemin={0}
        aria-valuemax={rotationSeconds}
        aria-valuenow={secondsRemaining}
      >
        <div className="qr-countdown__fill" style={{ width: `${progressPercent}%` }} />
      </div>
      <p className="qr-countdown__validity">Valide jusqu'à {formatTime(expiresAt)}</p>
    </div>
  )
}
