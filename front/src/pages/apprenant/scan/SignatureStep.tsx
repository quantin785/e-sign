import type { Seance } from '../../../api/types'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { CheckIcon, ClockIcon } from '../../../components/seance/ScanIcons'
import { ScanBottomBar } from '../../../components/seance/ScanBottomBar'
import { SignaturePad } from '../../../components/seance/SignaturePad'
import { ScanSeanceCard } from './ScanSeanceCard'

/** Absent de la maquette : lu par les lecteurs d'écran (description du bouton), invisible à l'écran. */
const EMPTY_DRAWING_MESSAGE = 'Veuillez signer dans la zone prévue.'
const EMPTY_DRAWING_MESSAGE_ID = 'signature-empty-message'
const SERVER_TIME_NOTICE =
  "Heure enregistrée par le serveur. Vous ne pouvez signer qu'une fois pour cette séance."

type SignatureStepProps = {
  firstName: string
  seance: Seance
  /** Image tracée (data URL), `null` tant que rien n'est tracé. */
  signature: string | null
  onSignatureChange: (signature: string | null) => void
  onSubmit: () => void
  isSubmitting: boolean
  /** Message de l'API après un envoi refusé qu'on peut corriger (tracé trop lourd, réseau). */
  errorMessage: string | null
}

/** Écran de signature (maquette 1.2) : la séance, la zone de signature et le bouton d'envoi. */
export function SignatureStep({
  firstName,
  seance,
  signature,
  onSignatureChange,
  onSubmit,
  isSubmitting,
  errorMessage,
}: SignatureStepProps) {
  const hasDrawing = signature !== null

  return (
    <section className="page scan-page">
      <p className="scan-page__greeting">Bonjour {firstName},</p>
      <h1 className="page__title">Signez votre présence</h1>

      <ScanSeanceCard seance={seance} />
      <SignaturePad onChange={onSignatureChange} disabled={isSubmitting} />

      {errorMessage && <Alert tone="error">{errorMessage}</Alert>}
      <p className="scan-page__notice">
        <ClockIcon />
        {SERVER_TIME_NOTICE}
      </p>

      <ScanBottomBar>
        {!hasDrawing && (
          <p id={EMPTY_DRAWING_MESSAGE_ID} className="visually-hidden">
            {EMPTY_DRAWING_MESSAGE}
          </p>
        )}
        <Button
          className="button--full"
          onClick={onSubmit}
          disabled={!hasDrawing || isSubmitting}
          aria-describedby={hasDrawing ? undefined : EMPTY_DRAWING_MESSAGE_ID}
        >
          <CheckIcon />
          Valider ma présence
        </Button>
      </ScanBottomBar>
    </section>
  )
}
