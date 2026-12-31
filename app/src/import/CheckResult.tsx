import { Icon } from '../shared/Icon.tsx'
import type { CheckAction, CheckReport } from './checkSentences.ts'

interface CheckResultProps {
  report: CheckReport
  onAction: (action: CheckAction) => void
}

/** Shows whether the current unit can be read cleanly, with one-click fixes for problems. */
export function CheckResult({ report, onAction }: CheckResultProps) {
  const isWarn = report.kind === 'warn'
  return (
    <div className={isWarn ? 'import-check import-warn' : 'import-check'}>
      <div className="import-check-head">
        <Icon name={isWarn ? 'warn' : 'okay'} />
        <span role="status" aria-label="Check">
          {report.summary}
        </span>
      </div>
      {report.items.map((item, index) => (
        <div className="import-check-item" key={index}>
          <span>{item.text}</span>
          {item.actions.map((button) => (
            <button key={button.label} className="box" onClick={() => onAction(button.action)}>
              {button.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
