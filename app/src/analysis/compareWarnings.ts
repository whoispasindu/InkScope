import { CORRECTIONS, pText, TESTS } from '../shared/compareWords.ts'
import type { AnalysisSettings, CompareResult, CompareSettings, GroupTest } from '../shared/engine.ts'
import { many } from '../shared/text.ts'
import { smallestGroup, TOO_FEW_FOR_RANKS } from './compareChecks.ts'

interface CompareWarning {
  text: string
  /** A button that solves it */
  action?: { name: string; test?: GroupTest; changes?: Partial<CompareSettings> }
}

const SURE = 0.05

/** What the user should know about the chosen test, above the report */
export function compareWarnings(result: CompareResult, { compare: chosen }: AnalysisSettings): CompareWarning[] {
  const { test, question } = chosen
  const { spread, terms, pairs, correction, chance } = result.compare
  const warnings: CompareWarning[] = []
  if (!result.compare.test) return warnings
  if (spread && spread.p !== null && spread.p < SURE) {
    const start = `The spreads of the groups differ (Brown–Forsythe ${pText(spread.p)}).`
    const better: GroupTest | undefined = ({ anova: 'welch_anova', student_t: 'welch_t' } as const)[test as 'anova' | 'student_t']
    if (better) warnings.push({ text: `${start} ${TESTS[question][test as GroupTest]!.name} needs equal spreads. ${TESTS[question][better]!.name} does not.`, action: { name: `Use ${TESTS[question][better]!.name}`, test: better } })
    if (test === 'two_way') warnings.push({ text: `${start} Two-way ANOVA needs equal spreads, so be careful with a p near 0.05.` })
  }
  const together = terms.find((term) => term.name === 'both')
  if (together && together.p! < SURE) {
    warnings.push({
      text: `One factor changes the effect of the other (interaction ${pText(together.p!)}). The two main effects alone do not tell the whole story.`,
      ...(chosen.cells === 'first' || chosen.cells === 'second' ? { action: { name: 'Compare inside each group', changes: { cells: 'second_in_first' } } } : {}),
    })
  }
  if (pairs.length > 1 && correction === 'none') warnings.push({ text: `${many(pairs.length, 'pair')} without a correction: if nothing differs, the chance of at least one false find can reach ${Math.round(chance * 100)} %.`, action: { name: `Correct with ${CORRECTIONS.holm.name}`, changes: { correction: 'holm' } } })
  if ((question === 'one' || question === 'two' || question === 'pairs') && chosen.side !== 'two') warnings.push({ text: 'A one-sided test is only right if you chose the direction before you saw the data.', action: { name: 'Use both sides', changes: { side: 'two' } } })
  const fewest = smallestGroup(result)
  if (test === 'kruskal' && fewest < TOO_FEW_FOR_RANKS) warnings.push({ text: `With ${many(fewest, 'value')} in a group, the p of this test is only rough, and it can hardly find which pairs differ.` })
  return warnings
}
