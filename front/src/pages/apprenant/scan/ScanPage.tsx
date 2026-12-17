import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError, HTTP_STATUS } from '../../../api/client'
import { createSignTicket, createSignature } from '../../../api/scan'
import type { SignResult } from '../../../api/scan'
import type { Seance } from '../../../api/types'
import { useAuth } from '../../../auth/AuthContext'
import { LoadingIndicator } from '../../../components/ui/LoadingIndicator'
import '../../../components/seance/seance.css'
import { ScanError } from './ScanError'
import { INVALID_QR_REFUSAL, describeRefusal, type ScanRefusal } from './scanRefusal'
import { SignatureConfirmation } from './SignatureConfirmation'
import { SignatureStep } from './SignatureStep'

const INVALID_QR_MESSAGE = "Ce QR n'est pas valide. Rescannez le QR affiché au tableau."
const GENERIC_ERROR_MESSAGE = 'Une erreur est survenue. Réessayez.'

/** Ce que contient l'URL ouverte par l'appareil photo : `/scan?seance=<id>&code=<code>`. */
type ScanRequest = { seanceId: number; code: string }

/** Étapes de la page : chargement → signature (→ envoi) → confirmation, ou erreur. */
type ScanState =
  | { step: 'loading' }
  | { step: 'signing'; seance: Seance; isSubmitting: boolean; errorMessage: string | null }
  | { step: 'done'; result: SignResult }
  | { step: 'error'; refusal: ScanRefusal; message: string; seance: Seance | null; canRetry: boolean }

const LOADING: ScanState = { step: 'loading' }
const INVALID_QR: ScanState = {
  step: 'error',
  refusal: INVALID_QR_REFUSAL,
  message: INVALID_QR_MESSAGE,
  seance: null,
  canRetry: false,
}

/** Lit les paramètres de l'URL ; `null` si l'un manque ou si l'id n'est pas un entier positif. */
function readScanRequest(seanceParam: string | null, code: string | null): ScanRequest | null {
  if (!seanceParam || !/^\d+$/.test(seanceParam) || !code) return null
  const seanceId = Number(seanceParam)
  return seanceId > 0 ? { seanceId, code } : null
}

function messageOf(error: unknown) {
  if (!(error instanceof ApiError)) return GENERIC_ERROR_MESSAGE
  // Une erreur de validation (422) porte son message sur le champ `signature`.
  return error.fieldErrors.signature ?? error.message
}

/** Erreurs à l'envoi que l'apprenant corrige sur place, sans rescanner : tracé refusé, réseau. */
function canResendSignature(error: unknown) {
  if (!(error instanceof ApiError)) return false
  return error.status === HTTP_STATUS.UNPROCESSABLE_ENTITY || error.status === HTTP_STATUS.NETWORK_ERROR
}

function isNetworkError(error: unknown) {
  return error instanceof ApiError && error.status === HTTP_STATUS.NETWORK_ERROR
}

/** Écran d'erreur pour un refus de l'API : son message, et le titre propre à ce refus. */
function errorState(error: unknown, seance: Seance | null, canRetry: boolean): ScanState {
  const message = messageOf(error)
  return { step: 'error', refusal: describeRefusal(message, error), message, seance, canRetry }
}

/** Fait vérifier le code par l'API et renvoie l'étape suivante : signature, ou erreur. */
async function requestSignTicket(request: ScanRequest): Promise<ScanState> {
  try {
    const { seance } = await createSignTicket(request.seanceId, request.code)
    return { step: 'signing', seance, isSubmitting: false, errorMessage: null }
  } catch (error) {
    return errorState(error, null, isNetworkError(error))
  }
}

/**
 * Page ouverte par le scan du QR : le serveur vérifie le code, puis l'apprenant signe.
 * Le front n'applique aucune règle : il affiche les refus de l'API tels quels.
 */
export function ScanPage() {
  const [searchParams] = useSearchParams()
  const seanceParam = searchParams.get('seance')
  const codeParam = searchParams.get('code')
  const scanRequest = useMemo(() => readScanRequest(seanceParam, codeParam), [seanceParam, codeParam])
  const { user } = useAuth()
  const [state, setState] = useState<ScanState>(scanRequest ? LOADING : INVALID_QR)
  const [signature, setSignature] = useState<string | null>(null)
  const hasScannedRef = useRef(false)

  useEffect(() => {
    // Un seul scan, même si React lance l'effet deux fois (StrictMode) : chaque scan compte dans le limiteur.
    if (!scanRequest || hasScannedRef.current) return
    hasScannedRef.current = true
    void requestSignTicket(scanRequest).then(setState)
  }, [scanRequest])

  function retryScan(request: ScanRequest) {
    setState(LOADING)
    void requestSignTicket(request).then(setState)
  }

  async function submitSignature(seance: Seance) {
    if (!signature) return
    setState({ step: 'signing', seance, isSubmitting: true, errorMessage: null })
    try {
      setState({ step: 'done', result: await createSignature(seance.id, signature) })
    } catch (error) {
      if (canResendSignature(error)) {
        setState({ step: 'signing', seance, isSubmitting: false, errorMessage: messageOf(error) })
        return
      }
      setState(errorState(error, seance, false))
    }
  }

  if (state.step === 'loading') return <LoadingIndicator />
  if (state.step === 'done') return <SignatureConfirmation result={state.result} />
  if (state.step === 'error') {
    const retry = state.canRetry && scanRequest ? () => retryScan(scanRequest) : undefined
    return <ScanError refusal={state.refusal} message={state.message} seance={state.seance} onRetry={retry} />
  }

  return (
    <SignatureStep
      firstName={user?.firstName ?? ''}
      seance={state.seance}
      signature={signature}
      onSignatureChange={setSignature}
      onSubmit={() => void submitSignature(state.seance)}
      isSubmitting={state.isSubmitting}
      errorMessage={state.errorMessage}
    />
  )
}
