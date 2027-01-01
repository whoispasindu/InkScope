import type { CompareResult, GroupQuestion, GroupTest } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { CHECK_STATES, checksFor } from './compareChecks.ts'
import { useReport } from './report.ts'

/** The test of each question that needs the most. Its checks stand in the report before the user has chosen. */
const STRICTEST: Record<GroupQuestion, GroupTest> = { one: 'one_t', two: 'student_t', pairs: 'paired_t', many: 'anova', again: 'friedman', factors: 'two_way' }

/** What the chosen test needs, and what InkScope found */
export function CheckList() {
  const { result, settings } = useReport()
  const { test, question } = settings.compare
  return (
    <ul className="check-list">
      {checksFor(result as CompareResult, settings, test || STRICTEST[question]).map(({ state, title, text }) => (
        <li key={title}>
          <span className={`check-${state}`}><Icon name={CHECK_STATES[state].icon} size={18} /></span>
          <strong>{title}<small className={`check-${state}`}>{CHECK_STATES[state].word}</small></strong>
          <span>{text}</span>
        </li>
      ))}
    </ul>
  )
}
