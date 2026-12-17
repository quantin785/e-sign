import { Link } from 'react-router'
import type { SignResult } from '../../../api/scan'
import { CheckIcon } from '../../../components/seance/ScanIcons'
import { ScanBottomBar } from '../../../components/seance/ScanBottomBar'
import { formatTime } from '../../../utils/dates'

/** Confirmation après la signature (carte verte de la maquette 1.3), avec l'heure renvoyée par l'API. */
export function SignatureConfirmation({ result }: { result: SignResult }) {
  const { seance, emargement } = result
  const signedAt = emargement.signedAt ? ` · signée à ${formatTime(emargement.signedAt)}` : ''

  return (
    <section className="page scan-page">
      <div className="scan-success">
        <span className="scan-page__icon scan-page__icon--success" aria-hidden="true">
          <CheckIcon />
        </span>
        <h1 className="scan-success__title">Présence enregistrée</h1>
        <p className="scan-success__subtitle">{`${seance.title}${signedAt}`}</p>
      </div>
      <ScanBottomBar>
        <Link to="/apprenant" className="button button--outline button--full">
          Voir mon planning
        </Link>
      </ScanBottomBar>
    </section>
  )
}
