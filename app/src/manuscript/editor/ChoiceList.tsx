export interface ChoiceOption<T extends string> {
  id: T
  title: string
  text: string
}

/** A list of choices where one is active. */
export function ChoiceList<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly ChoiceOption<T>[]
  onChange: (value: T) => void
}) {
  return (
    <div className="paper-choices" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button key={option.id} type="button" role="radio" aria-checked={value === option.id} onClick={() => onChange(option.id)}>
          <span className="choice-dot" />
          <span><strong>{option.title}</strong><small>{option.text}</small></span>
        </button>
      ))}
    </div>
  )
}
