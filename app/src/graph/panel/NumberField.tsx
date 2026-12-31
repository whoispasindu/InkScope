import { useState } from 'react'
import { formatNumber } from '../../shared/cells.ts'
import { TextField } from '../../shared/controls.tsx'
import { readNumber } from './units.ts'

export interface NumberFieldProps {
  /** Current value, or null when empty (automatic). */
  value: number | null
  placeholder?: string
  label: string
  /** True when an empty box sends null. */
  allowEmpty?: boolean
  /** True when only whole numbers are allowed. */
  whole?: boolean
  min?: number
  max?: number
  /** Extra check after parsing. Return a warning sentence to refuse the value, or empty string to accept. */
  check?: (value: number | null) => string
  /** Warning shown when the text is not a valid number in range. */
  wrongText?: string
  onChange: (value: number | null) => void
  /** If given, reports the warning to the parent instead of rendering it below the field. */
  onError?: (message: string) => void
}

/** A TextField for a number with placeholder, parsing, range checks and a warning. */
export function NumberField({
  value,
  placeholder,
  label,
  allowEmpty = false,
  whole = false,
  min,
  max,
  check,
  wrongText,
  onChange,
  onError,
}: NumberFieldProps) {
  const [warning, setWarning] = useState('')
  const [prevValue, setPrevValue] = useState(value)
  if (prevValue !== value) {
    setPrevValue(value)
    setWarning('')
  }

  const report = (message: string) => {
    if (onError) onError(message)
    else setWarning(message)
  }

  const handleDone = (raw: string) => {
    const parsed = readNumber(raw)
    if (parsed === 'wrong') {
      report(wrongText ?? 'Type a number, for example 2.5.')
      return
    }
    if (parsed === null) {
      if (!allowEmpty) {
        report(wrongText ?? 'Type a number, for example 2.5.')
        return
      }
      const problem = check?.(null) ?? ''
      if (problem) {
        report(problem)
        return
      }
      report('')
      if (value !== null) onChange(null)
      return
    }
    if (whole && !Number.isInteger(parsed)) {
      report(wrongText ?? 'Type a whole number.')
      return
    }
    if ((min !== undefined && parsed < min) || (max !== undefined && parsed > max)) {
      report(wrongText ?? 'Type a number in the allowed range.')
      return
    }
    const problem = check?.(parsed) ?? ''
    if (problem) {
      report(problem)
      return
    }
    report('')
    if (parsed !== value) onChange(parsed)
  }

  const text = value === null ? '' : formatNumber(value)
  const field = <TextField value={text} placeholder={placeholder} label={label} numeric={whole} onDone={handleDone} />
  if (onError) return field
  return (
    <div className="plot-num-field">
      {field}
      {warning && (
        <p role="alert" className="warning">
          {warning}
        </p>
      )}
    </div>
  )
}
