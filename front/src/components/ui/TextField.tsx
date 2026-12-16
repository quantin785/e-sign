import { useId, type InputHTMLAttributes } from 'react'

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  /** Message d'erreur affiché sous le champ (ex. erreur de validation de l'API). */
  error?: string
}

/** Champ de saisie avec son libellé, relié au champ pour les lecteurs d'écran. */
export function TextField({ label, error, ...inputProps }: TextFieldProps) {
  const inputId = useId()
  const errorId = `${inputId}-error`

  return (
    <div className="text-field">
      <label htmlFor={inputId} className="text-field__label">
        {label}
      </label>
      <input
        id={inputId}
        className="text-field__input"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {error && (
        <p id={errorId} className="text-field__error">
          {error}
        </p>
      )}
    </div>
  )
}
