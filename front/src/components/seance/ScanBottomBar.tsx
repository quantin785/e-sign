import type { ReactNode } from 'react'
import './seance.css'

/** Barre d'actions collée en bas de l'écran, avec un séparateur (écrans de scan, maquettes 1.2 à 1.4). */
export function ScanBottomBar({ children }: { children: ReactNode }) {
  return <div className="scan-bottom-bar">{children}</div>
}
