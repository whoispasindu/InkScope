import { resultNumber, withUnit } from '../shared/analysisText.ts'
import { formatNumber } from '../shared/cells.ts'
import { dfText, pairsName, pNumber, STARS, testName, twoDecimals, usesRanks } from '../shared/compareWords.ts'
import type { AnalysisSettings, CompareResult, Table } from '../shared/engine.ts'
import { factorNames, intervalText } from './compareSentences.ts'
import type { DetailTable } from './details.ts'
import type { Head } from './tables.ts'

const SIGNED_EFFECT: Head = { text: 'r', tip: 'Effect size from −1 to 1 (rank-biserial)' }
const HEDGES: Head = { text: 'Hedges g', tip: 'Effect size: the difference in standard deviations' }

/** The tables of a comparison, by the name of their section. There is none before a test is chosen. */
export function compareTables(result: CompareResult, settings: AnalysisSettings, table: Table): Record<string, DetailTable> {
  const { test, terms, pairs } = result.compare
  if (!test) return {}
  return { result: terms.length ? termsTable(result, settings, table) : testTable(result, settings), ...(pairs.length ? { pairs: pairsTable(result, settings) } : {}) }
}

/** “+1.20”, because the direction of a difference matters */
const signed = (value: number | null, decimals: number) => `${value !== null && value > 0 ? '+' : ''}${resultNumber(value, decimals)}`

function testTable({ compare, datasets }: CompareResult, settings: AnalysisSettings): DetailTable {
  const { question, test: how, number } = settings.compare
  const { value, p, effect, df, df2, difference, low, high } = compare.test!
  const unit = datasets[0].units.y
  const minus = question === 'one' ? `${datasets[0].name} minus ${formatNumber(number)}` : `${datasets[1]?.name} minus ${datasets[0].name}`
  const [main, shift, size]: [Head, Head, Head] = {
    mann_whitney: [{ text: 'U' }, { text: withUnit('Shift', unit), tip: 'The middle of all differences between the groups (Hodges–Lehmann)' }, SIGNED_EFFECT] as [Head, Head, Head],
    signed_rank: [{ text: 'V', tip: 'Sum of the ranks of the positive differences' }, { text: withUnit('Median difference', unit), tip: minus }, SIGNED_EFFECT] as [Head, Head, Head],
    welch_anova: [{ text: 'F' }, { text: '' }, { text: 'ω²', tip: 'Effect size: part of the variation that goes with the groups' }] as [Head, Head, Head],
    kruskal: [{ text: 'H', tip: 'Corrected for equal values' }, { text: '' }, { text: 'ε²', tip: 'Effect size, from 0 to 1' }] as [Head, Head, Head],
    friedman: [{ text: 'Q', tip: 'Corrected for equal values' }, { text: '' }, { text: 'W', tip: 'Effect size: Kendall’s W, from 0 to 1' }] as [Head, Head, Head],
  }[how as 'kruskal'] ?? [{ text: 't' }, { text: withUnit(question === 'pairs' ? 'Mean difference' : 'Difference', unit), tip: minus }, HEDGES]
  const columns: [Head, string][] = [[main, usesRanks(how) && difference !== null ? formatNumber(value) : twoDecimals(value)]]
  if (df !== null) columns.push([df2 === null ? { text: 'df', tip: 'Degrees of freedom' } : { text: 'df 1', tip: 'Number of groups − 1' }, dfText(df)])
  if (df2 !== null) columns.push([{ text: 'df 2', tip: 'Corrected for the different spreads' }, dfText(df2)])
  columns.push([{ text: 'p' }, pNumber(p)])
  if (difference !== null) columns.push([shift, signed(difference, settings.decimals)])
  if (low !== null || high !== null) columns.push([{ text: '95 % CI', tip: 'Of the difference' }, intervalText(low, high, settings.decimals)])
  columns.push([size, twoDecimals(effect)])
  return { heads: [{ text: 'Test' }, ...columns.map(([head]) => head)], rows: [{ name: testName(settings.compare), cells: columns.map(([, text]) => text) }] }
}

function termsTable({ compare }: CompareResult, settings: AnalysisSettings, table: Table): DetailTable {
  const [first, second] = factorNames(settings, table)
  const names = { groups: 'Between the groups', rest: 'Inside the groups', first, second, both: `${first} × ${second}` }
  const show = (value: number) => resultNumber(value, settings.decimals)
  return {
    heads: [
      { text: 'Source' }, { text: 'Sum of squares' }, { text: 'df', tip: 'Degrees of freedom' }, { text: 'Mean square' }, { text: 'F' }, { text: 'p' },
      second ? { text: 'ω²p', tip: 'Effect size: partial omega squared' } : { text: 'ω²', tip: 'Effect size: part of the variation that goes with the groups' },
    ],
    rows: compare.terms.map(({ name, squares, df, mean_square, f, p, effect }) => ({ name: names[name], cells: [show(squares), dfText(df), show(mean_square), f === null ? '' : twoDecimals(f), pNumber(p), effect === null ? '' : twoDecimals(effect)] })),
  }
}

/** The correction of a whole set of pairs also makes the intervals wider. Other corrections change only p. */
export const correctsIntervals = ({ compare }: CompareResult) => ['tukey', 'games_howell', 'bonferroni'].includes(compare.correction)

function pairsTable(result: CompareResult, settings: AnalysisSettings): DetailTable {
  const { pairs, correction } = result.compare
  const ranks = usesRanks(settings.compare.test)
  const unit = result.datasets[0].units.y
  const [hasZ, hasInterval] = [pairs[0].z !== null, pairs[0].low !== null]
  return {
    heads: [
      { text: 'Pair' },
      settings.compare.test === 'kruskal' ? { text: withUnit('Medians', unit), tip: 'Difference of the medians' } : { text: withUnit(ranks ? 'Median difference' : 'Difference', unit), tip: 'Second group minus first group' },
      ...(hasZ ? [{ text: 'z', tip: 'From the mean ranks' }] : []),
      ...(hasInterval ? [{ text: '95 % CI', tip: correctsIntervals(result) ? 'Corrected, like p' : 'Not corrected for many pairs' }] : []),
      { text: correction === 'none' ? 'p' : 'p, corrected', tip: pairsName(settings.compare, correction) },
      ranks ? SIGNED_EFFECT : { ...HEDGES, text: settings.compare.question === 'factors' ? 'd' : HEDGES.text },
      { text: 'Mark', tip: STARS },
    ],
    rows: pairs.map(({ name, first, difference, z, low, high, p, effect, mark }, pair) => ({
      name, pair: first === null ? undefined : pair,
      cells: [signed(difference, settings.decimals), ...(hasZ ? [twoDecimals(z)] : []), ...(hasInterval ? [intervalText(low, high, settings.decimals)] : []), pNumber(p), twoDecimals(effect), mark],
    })),
  }
}
