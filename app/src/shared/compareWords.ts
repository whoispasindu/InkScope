import type { CellPairs, CompareSettings, Correction, GroupQuestion, GroupTest } from './engine.ts'

/** The questions of “Compare groups”, in the order of the list */
export const QUESTIONS: readonly (readonly [GroupQuestion, string])[] = [
  ['one', 'One group and a number'], ['two', 'Two groups'], ['pairs', 'Two groups, in pairs'], ['many', 'Three or more groups'], ['again', 'Three or more, same subjects'], ['factors', 'Two factors'],
]

interface TestWords {
  name: string
  use: string
}

const SIGNED_RANK = 'Wilcoxon signed-rank test'

/** The tests for each question, with what each one asks. InkScope never chooses one. */
export const TESTS: Record<GroupQuestion, Partial<Record<GroupTest, TestWords>>> = {
  one: {
    one_t: { name: 'One-sample t-test', use: 'Is the mean different from the number?' },
    signed_rank: { name: SIGNED_RANK, use: 'Is the middle of the values different from the number? Uses ranks.' },
  },
  two: {
    welch_t: { name: 'Welch’s t-test', use: 'Compares two means. The spreads may be different.' },
    student_t: { name: 'Student’s t-test', use: 'Compares two means. The spreads must be equal.' },
    mann_whitney: { name: 'Mann–Whitney test', use: 'Is a value from one group usually larger than one from the other? Uses ranks.' },
  },
  pairs: {
    paired_t: { name: 'Paired t-test', use: 'Is the mean difference inside the pairs zero?' },
    signed_rank: { name: SIGNED_RANK, use: 'Are the differences inside the pairs centered on zero? Uses ranks.' },
  },
  many: {
    welch_anova: { name: 'Welch’s ANOVA', use: 'Compares all means. The spreads may be different.' },
    anova: { name: 'One-way ANOVA', use: 'Compares all means. The spreads must be equal.' },
    kruskal: { name: 'Kruskal–Wallis test', use: 'Are the values of one group usually larger? Uses ranks.' },
  },
  again: { friedman: { name: 'Friedman test', use: 'Is one of the measurements usually larger for the same subject? Uses ranks.' } },
  factors: { two_way: { name: 'Two-way ANOVA', use: 'The effect of each factor, and whether one changes the other.' } },
}

export const testsFor = (question: GroupQuestion) => Object.entries(TESTS[question]) as [GroupTest, TestWords][]

/** “Welch’s t-test”, or nothing before the user has chosen */
export const testName = ({ question, test }: CompareSettings) => (test && TESTS[question][test]?.name) || ''

export const usesRanks = (test: GroupTest | '') => test === 'signed_rank' || test === 'mann_whitney' || test === 'kruskal' || test === 'friedman'

export const CORRECTIONS: Record<Correction, TestWords> = {
  tukey: { name: 'Tukey', use: 'For all pairs at once. Needs equal spreads.' },
  games_howell: { name: 'Games–Howell', use: 'For all pairs at once. The spreads may be different.' },
  holm: { name: 'Holm', use: 'Safe for any set of pairs, and stronger than Bonferroni.' },
  bonferroni: { name: 'Bonferroni', use: 'Simple and strict. It can miss real differences.' },
  bh: { name: 'Benjamini–Hochberg', use: 'Limits the share of false finds, not every single one. For many pairs.' },
  none: { name: 'No correction', use: 'The more pairs you test, the more false finds you get.' },
}

/** How the pairs are compared: “Games–Howell test” or “Dunn’s test with Holm correction” */
export function pairsName({ question, test }: CompareSettings, correction: Correction): string {
  if (correction === 'tukey' || correction === 'games_howell') return `${CORRECTIONS[correction].name} test`
  const how = question === 'factors' ? 'comparisons of the cell means' : ({ kruskal: 'Dunn’s test', friedman: 'Wilcoxon signed-rank tests', welch_anova: 'Welch t-tests' } as Record<string, string>)[test] ?? 't-tests'
  return correction === 'none' ? `${how} without correction` : `${how} with ${CORRECTIONS[correction].name} correction`
}

/** Which means of two factors are compared, with the names of the factors */
export const cellPairs = (first: string, second: string): readonly (readonly [CellPairs, string])[] => [
  ['second_in_first', `${second}, inside each ${first}`], ['first_in_second', `${first}, inside each ${second}`], ['first', `${first}, over all ${second}`], ['second', `${second}, over all ${first}`],
]

export const SQUARES = [
  ['2', 'Type II', 'Each factor after the other one. Good when you first look at the two factors.'],
  ['3', 'Type III', 'Each effect after all others, also the interaction. SPSS uses this one.'],
  ['1', 'Type I', 'In the order of the factors. R’s aov uses this one.'],
] as const

/** What each mark above a pair means */
export const MARK_WORDS: Record<string, string> = { '***': '*** p < 0.001', '**': '** p < 0.01', '*': '* p < 0.05', 'n.s.': 'n.s. not significant' }

export const STARS = '* p < 0.05, ** p < 0.01, *** p < 0.001'

/** In a sentence: “p = 0.012” */
export const pText = (p: number) => (p < 0.001 ? 'p < 0.001' : p > 0.999 ? 'p > 0.999' : `p = ${p.toFixed(3)}`)

/** In a table: “0.0123” */
export const pNumber = (p: number | null) => (p === null ? '' : p < 0.0001 ? '< 0.0001' : p > 0.9999 ? '> 0.9999' : p < 0.001 ? p.toPrecision(2) : p.toFixed(4))

/** Two decimals, with a real minus sign */
export const twoDecimals = (value: number | null) => (value === null ? '–' : Math.abs(value) < 0.005 ? '0.00' : value.toFixed(2).replace('-', '−'))

/** Degrees of freedom are whole numbers, or have one decimal after a correction. */
export const dfText = (df: number | null) => (df === null ? '–' : Number.isInteger(df) ? String(df) : df.toFixed(1))
