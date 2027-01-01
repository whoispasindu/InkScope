import { Icon } from '../../shared/Icon.tsx'
import { whole } from '../../shared/text.ts'
import { clock } from '../paperWords.ts'
import type { EarlierCheck, ReadyZip } from './submissionEngine.ts'
import { earlierWords, grouped, zipFacts } from './submissionWords.ts'

const ICONS = { ready: 'okay', raw: 'help', found: 'cross' } as const
const COLORS = { ready: 'good', raw: 'asks', found: 'bad' } as const
const START = 8 // Letters of a fingerprint

/** What the ready ZIP is, so the author can prove later which file it was */
export function CheckedZip({ ready, isOld }: { ready: ReadyZip; isOld: boolean }) {
  return (
    <section className="submit-box" aria-label="The checked ZIP">
      <h3>{isOld ? `The ZIP from ${clock(new Date(ready.at))}` : 'This exact ZIP'}</h3>
      <dl className="submit-facts">
        {zipFacts(ready).map(({ name, value, mono }) => <div key={name}><dt>{name}</dt><dd className={mono ? 'mono' : undefined}>{value}</dd></div>)}
      </dl>
      <p>This is one check on one computer. The journal can use another LaTeX version, so its system can still find something.</p>
    </section>
  )
}

export function EarlierChecks({ checks }: { checks: EarlierCheck[] }) {
  if (!checks.length) return null
  return (
    <section className="submit-earlier" aria-label="Earlier checks">
      <h3>Earlier checks</h3>
      <ol className="submit-box">
        {checks.map((check) => {
          const { title, about } = earlierWords(check)
          return (
            <li key={`${check.at} ${check.fingerprint}`}>
              <span className={`submit-${COLORS[check.result]}`}><Icon name={ICONS[check.result]} size={17} /></span>
              <span><strong>{title}</strong><small>{about}</small></span>
              {check.fingerprint && <span className="mono" title={`The first ${whole(START)} letters of the fingerprint`}>{grouped(check.fingerprint.slice(0, START))}</span>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
