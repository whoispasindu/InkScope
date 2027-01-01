import { testsFor } from '../shared/compareWords.ts'
import type { CompareResult } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { CHECK_STATES, checksFor, worstState } from './compareChecks.ts'
import { useReport } from './report.ts'
import { useChooseTest } from './useChooseTest.ts'

const SUMMARY = { ok: 'The checks found no problem', look: 'Read the checks first', bad: 'A check found a problem' }

/** One card for each test that answers the question, with its checks. The user chooses. */
export function TestCards() {
  const { result, settings } = useReport()
  const chooseTest = useChooseTest()
  const choose = (test: Parameters<typeof chooseTest>[0]) => {
    chooseTest(test)
    document.querySelector('.report-scroll')?.scrollTo({ top: 0 })
  }
  return (
    <div className="test-cards">
      {testsFor(settings.compare.question).map(([test, { name, use }]) => {
        const checks = checksFor(result as CompareResult, settings, test)
        const worst = worstState(checks)
        const inUse = settings.compare.test === test
        return (
          <div key={test} role="group" aria-label={name} className={inUse ? 'test-card chosen' : 'test-card'}>
            <strong>{name}</strong>
            <p>{use}</p>
            <div className={`test-summary check-${worst}`}><Icon name={CHECK_STATES[worst].icon} size={17} />{SUMMARY[worst]}</div>
            <ul>
              {checks.map(({ state, title, text }) => (
                <li key={title} title={text}>
                  <span className={`check-${state}`}><Icon name={CHECK_STATES[state].icon} size={15} /></span>
                  <span>{title}</span>
                  <small>{CHECK_STATES[state].word}</small>
                </li>
              ))}
            </ul>
            <button className="box" disabled={inUse} aria-pressed={inUse} aria-label={inUse ? `${name} is in use` : `Use ${name}`} onClick={() => choose(test)}>{inUse ? 'In use' : 'Use this test'}</button>
          </div>
        )
      })}
    </div>
  )
}
