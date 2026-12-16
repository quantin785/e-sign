import type { ButtonHTMLAttributes } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** `primary` : action principale (fond bleu) ; `secondary` : action discrète (bordure). */
  variant?: 'primary' | 'secondary'
}

/** Bouton de l'application (hauteur minimale de 44 px, adaptée au tactile). */
export function Button({ variant = 'primary', className = '', type = 'button', ...buttonProps }: ButtonProps) {
  return <button type={type} className={`button button--${variant} ${className}`.trim()} {...buttonProps} />
}
