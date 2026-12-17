import { Link } from 'react-router'
import type { Seance } from '../../../api/types'
import { CrossIcon } from '../../../components/seance/ScanIcons'
import { ScanBottomBar } from '../../../components/seance/ScanBottomBar'
import { Button } from '../../../components/ui/Button'
import { ScanRefusedSeanceCard } from './ScanRefusedSeanceCard'
import type { ScanRefusal } from './scanRefusal'

type ScanErrorProps = {
  /** Titre et aide propres au refus. */
  refusal: ScanRefusal
  /** Message à afficher, en général celui de l'API. */
  message: string
  /** Séance déjà scannée (erreur au moment de signer), sinon `null`. */
  seance: Seance | null
  /** Affiche « Réessayer » (erreur réseau au scan). */
  onRetry?: () => void
}

/** Écran d'erreur du scan ou de la signature (maquette 1.4). */
export function ScanError({ refusal, message, seance, onRetry }: ScanErrorProps) {
  return (
    <section className="page scan-page scan-page--centered">
      <span className="scan-page__icon scan-page__icon--error" aria-hidden="true">
        <CrossIcon />
      </span>
      <h1 className="page__title">{refusal.title}</h1>
      <p className="scan-page__message">{message}</p>
      {seance && <ScanRefusedSeanceCard seance={seance} />}
      <ScanBottomBar>
        {onRetry && (
          <Button variant="secondary" className="button--full" onClick={onRetry}>
            Réessayer
          </Button>
        )}
        <Link to="/apprenant" className="button button--primary button--full">
          Retour à l'accueil
        </Link>
        {refusal.help && <p className="scan-bottom-bar__help">{refusal.help}</p>}
      </ScanBottomBar>
    </section>
  )
}
