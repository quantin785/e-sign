import { useId } from 'react'

export type SelectOption = { value: string; label: string }

type SelectFieldProps = {
  label: string
  value: string
  options: SelectOption[]
  placeholder: string
  required?: boolean
  disabled?: boolean
  onChange: (value: string) => void
}

/** Liste déroulante accessible avec un libellé et une option d'invite. */
export function SelectField({ label, value, options, placeholder, required, disabled, onChange }: SelectFieldProps) {
  const selectId = useId()

  return (
    <div className="text-field">
      <label htmlFor={selectId} className="text-field__label">{label}</label>
      <select
        id={selectId}
        className="text-field__input"
        value={value}
        required={required}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  )
}
