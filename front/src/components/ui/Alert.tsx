import type { ReactNode } from 'react'

type AlertProps = {
  /** `error` est annoncé aux lecteurs d'écran (`role="alert"`) ; `info` reste discret. */
  tone: 'error' | 'info' | 'success'
  children: ReactNode
}

/** Bandeau de message (erreur, information ou succès). */
export function Alert({ tone, children }: AlertProps) {
  return (
    <div className={`alert alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}
