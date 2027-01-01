import { useApp } from '../shared/app.ts'
import { TESTS } from '../shared/compareWords.ts'
import type { GroupTest } from '../shared/engine.ts'
import { withTest } from './compareChanges.ts'
import { useReport } from './report.ts'

/** Uses a test that the user has chosen, and says so. */
export function useChooseTest() {
  const { say } = useApp()
  const { settings: { compare }, change, pickPoint } = useReport()
  return (test: GroupTest) => {
    const name = TESTS[compare.question][test]!.name
    pickPoint(null)
    change({ compare: withTest(compare, test) })
    say(compare.test ? `The report now uses: ${name}. If you changed it after seeing a result, say so in your paper.` : `You chose: ${name}. It is written in the report.`)
  }
}
