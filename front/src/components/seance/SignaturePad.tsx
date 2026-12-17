import { useEffect, useRef, type PointerEvent } from 'react'
import './seance.css'

/**
 * Résolution maximale du canvas : au-delà (écrans ×3), l'image dépasserait la taille acceptée
 * par l'API sans être plus lisible.
 */
const MAX_PIXEL_RATIO = 2

/** Identifiant du texte qui décrit la zone de tracé (lu par les lecteurs d'écran). */
const HINT_ID = 'signature-pad-hint'

/**
 * Longueur minimale du tracé, en pixels CSS, pour accepter la signature : un simple appui
 * (un point) ou un trait minuscule ne compte pas comme une signature.
 */
const MIN_DRAWING_LENGTH = 30

type SignaturePadProps = {
  /**
   * Appelée après chaque trait avec l'image PNG (data URL), ou `null` après « Effacer »
   * ou tant que le tracé est trop court.
   */
  onChange: (signature: string | null) => void
  /** Bloque le tracé et le bouton « Effacer » (pendant l'envoi). */
  disabled?: boolean
}

/** Position du pointeur dans le canvas, en pixels CSS. */
function pointIn(canvas: HTMLCanvasElement, event: PointerEvent<HTMLCanvasElement>) {
  const box = canvas.getBoundingClientRect()
  return { x: event.clientX - box.left, y: event.clientY - box.top }
}

/**
 * Zone de signature au doigt ou à la souris (canvas natif, Pointer Events).
 * N'appelle jamais l'API : elle remonte l'image au parent.
 */
export function SignaturePad({ onChange, disabled = false }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isDrawingRef = useRef(false)
  // Longueur totale tracée depuis le dernier « Effacer », et dernier point du trait en cours.
  const drawnLengthRef = useRef(0)
  const lastPointRef = useRef({ x: 0, y: 0 })

  // Taille réelle du canvas = taille affichée × densité de l'écran (limitée), pour un trait net.
  // Le trait garde le style par défaut du canvas : noir et fin, ce qui garde l'image légère.
  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
    canvas.width = canvas.clientWidth * ratio
    canvas.height = canvas.clientHeight * ratio
    context.scale(ratio, ratio)
  }, [])

  function startStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled) return
    const canvas = event.currentTarget
    const context = canvas.getContext('2d')
    if (!context) return

    // La capture garde le trait même si le doigt sort un instant de la zone.
    canvas.setPointerCapture(event.pointerId)
    isDrawingRef.current = true
    const { x, y } = pointIn(canvas, event)
    lastPointRef.current = { x, y }
    context.beginPath()
    context.moveTo(x, y)
  }

  function continueStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return
    const canvas = event.currentTarget
    const context = canvas.getContext('2d')
    if (!context) return

    const { x, y } = pointIn(canvas, event)
    const last = lastPointRef.current
    drawnLengthRef.current += Math.hypot(x - last.x, y - last.y)
    lastPointRef.current = { x, y }
    context.lineTo(x, y)
    context.stroke()
  }

  function endStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return
    isDrawingRef.current = false
    const isLongEnough = drawnLengthRef.current >= MIN_DRAWING_LENGTH
    onChange(isLongEnough ? event.currentTarget.toDataURL('image/png') : null)
  }

  function clear() {
    const canvas = canvasRef.current
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
    drawnLengthRef.current = 0
    onChange(null)
  }

  return (
    <div className="signature-pad">
      <div className="signature-pad__header">
        <h2 className="signature-pad__title">Votre signature</h2>
        <button type="button" className="signature-pad__clear" onClick={clear} disabled={disabled}>
          Effacer
        </button>
      </div>
      <div className="signature-pad__zone">
        <canvas
          ref={canvasRef}
          className="signature-pad__canvas"
          aria-label="Zone de signature"
          aria-describedby={HINT_ID}
          onPointerDown={startStroke}
          onPointerMove={continueStroke}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
        />
        {/* Ligne de base et consigne sous le tracé, dans la zone pointillée (ne bloquent pas le doigt). */}
        <div className="signature-pad__baseline" aria-hidden="true" />
        <span id={HINT_ID} className="signature-pad__hint">Signez avec le doigt</span>
      </div>
    </div>
  )
}
