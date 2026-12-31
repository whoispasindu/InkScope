import { Icon } from './Icon.tsx'

export interface Check {
  text: string
  actions?: { text: string; run: () => void }[]
}

/** The line below a page that says what a reader of the paper would notice, each with a button that repairs it. */
export function CheckBar({ checks, good }: { checks: Check[]; good: string }) {
  return (
    <div className={checks.length ? 'check-bar open' : 'check-bar'}>
      <div role="status" aria-label="Check">
        <Icon name={checks.length ? 'warn' : 'okay'} size={16} />
        <span>{checks.length === 0 ? good : checks.length === 1 ? 'Please check one thing.' : `Please check ${checks.length} things.`}</span>
      </div>
      {checks.map(({ text, actions = [] }) => (
        <div key={text}>
          <span>{text}</span>
          {actions.map((action) => <button key={action.text} className="box" onClick={action.run}>{action.text}</button>)}
        </div>
      ))}
    </div>
  )
}
