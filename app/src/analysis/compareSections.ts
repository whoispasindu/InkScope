import { testsFor, usesRanks } from '../shared/compareWords.ts'
import type { AnalysisSettings, CompareResult } from '../shared/engine.ts'
import type { Section } from './sections.ts'
import { correctsIntervals } from './compareTables.ts'

/** A list of pairs is only for more than two groups. */
export const hasPairs = ({ question }: AnalysisSettings['compare']) => question === 'many' || question === 'again' || question === 'factors'

/** The parts of a comparison of groups. Before the user has chosen a test, the cards of the tests come first. */
export function compareSections(settings: AnalysisSettings, result: CompareResult | null): readonly Section[] {
  const { compare } = settings
  if (!result?.datasets.length) return []
  const { test, pairs, normal, places, problem } = result.compare
  const cards = (id: string, title: string, note: string): Section => ({ id, title, note })
  return [
    ...(test ? [{ id: 'result', title: 'Result', words: true }] : problem || compare.test ? [] : [cards('choose', 'Choose a test', 'InkScope does not choose for you, and it shows no result before you have chosen. Point at a check to read more.')]),
    ...(pairs.length && hasPairs(compare) ? [{
      id: 'pairs', title: 'Which groups differ', words: true,
      note: `${correctsIntervals(result) || usesRanks(compare.test) ? '' : 'The intervals are not corrected, only p is. '}${pairs.some((pair) => pair.first !== null) ? 'Click a pair to see it in the picture.' : ''}`,
    }] : []),
    { id: 'picture', title: 'Picture' },
    ...(problem && !normal.length ? [] : [{ id: 'checks', title: compare.test ? 'What this test needs' : 'What the checks say', note: compare.test ? 'A check can show a problem. It can never prove that everything is right.' : 'These are the checks for the test that needs the most.' }]),
    { id: 'groups', title: 'The groups' },
    ...(places.length ? [{ id: 'normal', title: 'Normal distribution (Q–Q plot)', note: 'Points near the dashed line fit a normal distribution. Watch the ends: a curve there means a long tail.' }] : []),
    ...(compare.test && testsFor(compare.question).length > 1 ? [cards('other', 'All tests for this question', 'If you choose another test after you have seen a result, say so in your paper.')] : []),
  ]
}
