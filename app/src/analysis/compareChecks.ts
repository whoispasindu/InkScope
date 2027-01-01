import { resultNumber } from '../shared/analysisText.ts'
import { pText, usesRanks } from '../shared/compareWords.ts'
import type { AnalysisSettings, CompareResult, GroupTest } from '../shared/engine.ts'
import type { IconName } from '../shared/iconPaths.ts'
import { many, whole } from '../shared/text.ts'

/** `you`: InkScope cannot check it. */
export type CheckState = 'ok' | 'look' | 'bad' | 'you'

export interface Check {
  state: CheckState
  title: string
  text: string
}

export const CHECK_STATES: Record<CheckState, { word: string; icon: IconName }> = {
  ok: { word: 'Good', icon: 'okay' },
  look: { word: 'Look', icon: 'warn' },
  bad: { word: 'Problem', icon: 'problem' },
  you: { word: 'You decide', icon: 'help' },
}

const SURE = 0.05
/** With fewer values, no check can find a problem. */
const FEW = 8
/** From here on, a mean is usually safe also without a normal distribution. */
const ENOUGH = 30
/** With fewer values in a group, p of a rank test is only rough. */
export const TOO_FEW_FOR_RANKS = 5
const WIDE = 3

export const smallestGroup = ({ datasets }: CompareResult) => Math.min(...datasets.map((dataset) => dataset.numbers?.count ?? 0))

/** What InkScope can check for one test, and what only the researcher knows. */
export function checksFor(result: CompareResult, settings: AnalysisSettings, test: GroupTest): Check[] {
  const { question } = settings.compare
  const { left_out } = result.compare
  const ranks = usesRanks(test)
  const fewest = smallestGroup(result)
  const checks: (Check | null)[] = [
    ranks ? { state: 'ok', title: 'Normal distribution', text: 'Not needed. This test uses ranks.' } : normalCheck(result, fewest),
    question === 'two' || question === 'many' || question === 'factors' ? spreadCheck(result, settings, test, fewest) : null,
    test === 'signed_rank' ? { state: 'look', title: 'Symmetry', text: 'The differences should spread about equally to both sides.' } : null,
    ranks && fewest < TOO_FEW_FOR_RANKS ? { state: 'look', title: 'Size', text: `With ${many(fewest, 'value')} in a group, a rank test can hardly find a difference.` } : null,
    left_out ? { state: 'ok', title: 'Missing values', text: `${many(left_out, 'row')} ${left_out === 1 ? 'is' : 'are'} not complete, so ${left_out === 1 ? 'it is' : 'they are'} left out.` } : null,
    independence(question),
  ]
  return checks.filter((check) => check !== null)
}

function normalCheck({ compare }: CompareResult, fewest: number): Check | null {
  const title = 'Normal distribution'
  if (!compare.normal.length) return null
  if (fewest < FEW) return { state: 'look', title, text: `Only ${many(fewest, 'value')}${compare.normal.length > 1 ? ' in a group' : ''}. No check can tell with so few. You must know it from earlier work.` }
  const tested = compare.normal.filter((one) => one.p !== null)
  if (tested.length < compare.normal.length) return { state: 'look', title, text: 'Shapiro–Wilk cannot be used for these values. Look at the Q–Q plot.' }
  const worst = tested.reduce((a, b) => (b.p! < a.p! ? b : a))
  if (worst.p! >= SURE) return { state: 'ok', title, text: `Shapiro–Wilk finds no clear problem (${tested.length > 1 ? 'smallest ' : ''}${pText(worst.p!)}).` }
  return {
    state: 'look', title,
    text: `${worst.name}: not exactly normal (Shapiro–Wilk ${pText(worst.p!)}). ${fewest >= ENOUGH ? `With ${whole(fewest)} or more values in each group, the means are usually still safe to compare.` : 'Look at the Q–Q plot.'}`,
  }
}

function spreadCheck({ compare, datasets }: CompareResult, { decimals }: AnalysisSettings, test: GroupTest, fewest: number): Check | null {
  const { spread } = compare
  if (!spread) return null
  const unit = datasets[0].units.y
  const line = `SD from ${resultNumber(spread.low, decimals)} to ${resultNumber(spread.high, decimals)}${unit && ` ${unit}`}${spread.p === null ? '' : ` (Brown–Forsythe ${pText(spread.p)})`}.`
  if (usesRanks(test)) return { state: 'look', title: 'Same shape', text: `To speak about medians, the groups need the same shape. ${line}` }
  if (test === 'welch_t' || test === 'welch_anova') return { state: 'ok', title: 'Equal spread', text: `Not needed for this test. ${line}` }
  if (spread.p !== null && spread.p < SURE) return { state: 'bad', title: 'Equal spread', text: `The spreads differ. ${line}` }
  const wide = fewest < FEW && (spread.ratio === null || spread.ratio > WIDE)
  return { state: wide ? 'look' : 'ok', title: 'Equal spread', text: `${wide ? `The groups are too small to decide, but one SD is ${spread.ratio === null ? 'zero' : `${Math.round(spread.ratio)} times another`}.` : 'No clear difference.'} ${line}` }
}

function independence(question: AnalysisSettings['compare']['question']): Check {
  const text = {
    pairs: 'Each pair must come from a different subject, such as a person, an animal or a sample.',
    again: 'Each row must be a different subject, such as a person, an animal or a sample.',
  }[question as 'pairs' | 'again'] ?? 'Each value must come from a different subject, such as a person, an animal or a sample.'
  return { state: 'you', title: question === 'pairs' ? 'Independent pairs' : 'Independent values', text: `${text} InkScope cannot see this.` }
}

/** The worst thing that the checks found, without what only the user knows */
export const worstState = (checks: readonly Check[]) => (['bad', 'look'] as const).find((state) => checks.some((check) => check.state === state)) ?? 'ok'
