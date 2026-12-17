import { Button } from '../ui/Button'
import { RollCallSummary } from './RollCallSummary'
import type { RollCallCounts } from './RollCallSummary'
import './seance.css'

type RollCallConfirmationProps = {
  counts: RollCallCounts
  /** Envoi en cours : les deux boutons sont désactivés (pas de double validation). */
  isSending: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Panneau de confirmation avant la validation de l'appel. */
export function RollCallConfirmation({ counts, isSending, onConfirm, onCancel }: RollCallConfirmationProps) {
  return (
    <section className="roll-call-confirmation" aria-label="Confirmation de l'appel">
      <h2 className="roll-call-confirmation__title">Valider l'appel ?</h2>
      <RollCallSummary counts={counts} />
      <p className="roll-call-confirmation__warning">
        Une fois l'appel validé, vous ne pourrez plus le modifier que par une correction.
      </p>
      <div className="roll-call-confirmation__actions">
        <Button onClick={onConfirm} disabled={isSending}>
          Confirmer
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={isSending}>
          Annuler
        </Button>
      </div>
    </section>
  )
}
