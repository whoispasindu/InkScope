import { resultNumber } from '../shared/analysisText.ts'
import { formatNumber } from '../shared/cells.ts'
import { dfText, pairsName, pText, SQUARES, testName, twoDecimals } from '../shared/compareWords.ts'
import type { AnalysisSettings, CompareResult, Table, TestNumbers, VarianceTerm } from '../shared/engine.ts'
import { whole } from '../shared/text.ts'

const SURE = 0.05
/** A longer list of pairs is only counted. */
const MOST_LISTED = 6
const NOT_EQUAL = ' A large p does not show that there is no difference.'

/** “one-way ANOVA” inside a sentence, but a test with the name of a person keeps its capital letter. */
const testInside = (settings: AnalysisSettings) => testName(settings.compare).replace(/^(One|Two|Paired)/, (word) => word.toLowerCase())
/** “body mass” inside a sentence, but “pH” and “DNA” stay as they are. */
const inside = (name: string) => (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name)
const withSpace = (unit: string) => (unit ? ` ${unit}` : '')

/** The names of the two factors */
export const factorNames = (settings: AnalysisSettings, table: Table): [string, string] => {
  const name = (id: string) => table.columns.find((column) => column.id === id)?.name ?? ''
  return [name(settings.group), name(settings.compare.second)]
}

/** “−1.20 to 3.40”. A one-sided interval has only one end. */
export function intervalText(low: number | null, high: number | null, decimals: number): string {
  if (low === null && high === null) return '–'
  if (low === null) return `below ${resultNumber(high, decimals)}`
  return high === null ? `above ${resultNumber(low, decimals)}` : `${resultNumber(low, decimals)} to ${resultNumber(high, decimals)}`
}

/** What a test found, and how large the effect is */
interface Finding {
  words: string
  effect: string
}

/** The result of the chosen test for a paper, and its effect size in plain words. Null before a test is chosen. */
export function testFinding(result: CompareResult, settings: AnalysisSettings, table: Table): Finding | null {
  const { test, terms } = result.compare
  if (!test || !settings.compare.test) return null
  const { question } = settings.compare
  const found = question === 'factors' ? factorsFinding(result, terms, settings, table) : question === 'many' || question === 'again' ? severalFinding(result, test, settings) : twoFinding(result, test, settings)
  return { ...found, effect: found.effect + (question !== 'factors' && test.p >= SURE ? NOT_EQUAL : '') }
}

/** The name of what was measured. Empty if each group is a column of its own. */
const measured = ({ datasets }: CompareResult, settings: AnalysisSettings) => (settings.group ? datasets[0].y_name : '')
const countOf = (result: CompareResult, place: number) => whole(result.datasets[place].numbers?.count ?? 0)
const sumOfCounts = ({ datasets }: CompareResult) => whole(datasets.reduce((sum, dataset) => sum + (dataset.numbers?.count ?? 0), 0))

function severalFinding(result: CompareResult, test: TestNumbers, settings: AnalysisSettings): Finding {
  const what = measured(result, settings)
  const groups = `the ${whole(result.datasets.length)} ${settings.compare.question === 'again' ? 'measurements' : 'groups'}`
  const start = test.p < SURE ? (what ? `${what} differed between ${groups}` : `${groups[0].toUpperCase()}${groups.slice(1)} differed`) : `No clear difference${what && ` in ${inside(what)}`} was found between ${groups}`
  const [letter, effect] = { kruskal: ['H', 'ε²'], friedman: ['Q', 'W'] }[settings.compare.test as 'kruskal' | 'friedman'] ?? ['F', 'ω²']
  const size = twoDecimals(test.effect)
  const count = settings.compare.question === 'again' ? `${countOf(result, 0)} subjects` : sumOfCounts(result)
  const says = {
    'ω²': ` About ${Math.round(Math.max(0, test.effect) * 100)} % of the variation${what && ` in ${inside(what)}`} goes with the groups.`,
    'ε²': ' It goes from 0 (no difference) to 1 (the groups do not overlap).',
    W: ' Kendall’s W goes from 0 (no common order) to 1 (the same order in every subject).',
  }[effect]
  return {
    words: `${start} (${testInside(settings)}, ${letter}(${dfText(test.df)}${test.df2 === null ? '' : `, ${dfText(test.df2)}`}) = ${twoDecimals(test.value)}, ${pText(test.p)}, ${effect} = ${size}, n = ${count}).`,
    effect: `Effect size: ${effect} = ${size}.${says}`,
  }
}

function twoFinding(result: CompareResult, test: TestNumbers, settings: AnalysisSettings): Finding {
  const { question, test: how, side, number } = settings.compare
  const { datasets } = result
  const unit = withSpace(datasets[0].units.y)
  const show = (value: number) => resultNumber(value, settings.decimals)
  const what = measured(result, settings)
  const [first, second] = [datasets[0].name, question === 'one' ? `${formatNumber(number)}${unit}` : datasets[1].name]
  const [size, sided] = [twoDecimals(test.effect), side === 'two' ? '' : ', one-sided']
  const ranks = how === 'mann_whitney' || how === 'signed_rank'
  const larger = (ranks ? test.effect : test.difference!) > 0 ? 'larger' : 'smaller'
  const start = test.p >= SURE ? `No clear difference${what && ` in ${inside(what)}`} was found between ${first} and ${second}`
    : how === 'mann_whitney' ? `${second} had ${larger} values${what && ` of ${inside(what)}`} than ${first}`
      : how === 'signed_rank' ? (question === 'one' ? `The values of ${first} were mostly ${larger} than ${second}` : `${second} was mostly ${larger} than ${first}`)
        : question === 'one' ? `The mean${what && ` ${inside(what)}`} of ${first} was ${show(Math.abs(test.difference!))}${unit} ${larger} than ${second}`
          : what ? `${what} was ${show(Math.abs(test.difference!))}${unit} ${larger} in ${second} than in ${first}` : `${second} was on average ${show(Math.abs(test.difference!))}${unit} ${larger} than ${first}`
  const count = question === 'two' ? `n = ${countOf(result, 0)} and ${countOf(result, 1)}` : `n = ${countOf(result, 0)}${question === 'pairs' ? ' pairs' : ''}`
  const interval = !ranks && side === 'two' ? `95 % CI of the difference ${intervalText(test.low, test.high, settings.decimals)}${unit}; ` : ''
  const value = ranks ? `${how === 'mann_whitney' ? 'U' : 'V'} = ${formatNumber(test.value)}` : `t(${dfText(test.df)}) = ${twoDecimals(test.value)}`
  const near = test.exact === false ? ' p comes from the normal approximation.' : ''
  const zeros = test.zeros ? ` ${test.zeros === 1 ? 'One difference is' : `${whole(test.zeros)} differences are`} exactly zero and left out.` : ''
  const says = how === 'mann_whitney' ? ` Take one value from each group: in ${Math.round((test.effect + 1) * 50)} % of all such pairs, the value of ${second} is the larger one.`
    : how === 'signed_rank' ? ' It goes from −1 to 1.'
      : question === 'two' ? ` The two means are ${twoDecimals(Math.abs(test.effect))} standard deviations apart.` : question === 'pairs' ? ' It counts in standard deviations of the differences.' : ' It counts in standard deviations.'
  return {
    words: `${start} (${interval}${testInside(settings)}, ${value}, ${pText(test.p)}${sided}, ${ranks ? 'r' : 'g'} = ${size}, ${count}).`,
    effect: `Effect size: ${ranks ? 'r' : 'g'} = ${size}.${says}${zeros}${near}`,
  }
}

function factorsFinding(result: CompareResult, terms: VarianceTerm[], settings: AnalysisSettings, table: Table): Finding {
  const [first, second] = factorNames(settings, table)
  const names: Partial<Record<VarianceTerm['name'], string>> = { first, second, both: 'Interaction' }
  const rest = terms.find((term) => term.name === 'rest')!
  const type = SQUARES.find(([id]) => Number(id) === settings.compare.squares)![1]
  const parts = terms.flatMap((term) => (names[term.name] ? [`${names[term.name]}: F(${dfText(term.df)}, ${dfText(rest.df)}) = ${twoDecimals(term.f)}, ${pText(term.p!)}, partial ω² = ${twoDecimals(term.effect)}`] : []))
  const counts = new Set(result.datasets.map((dataset) => dataset.numbers?.count))
  return {
    words: `${result.datasets[0].y_name}: two-way ANOVA with ${type} sums of squares. ${parts.join('. ')} (n = ${sumOfCounts(result)}).`,
    effect: counts.size > 1 ? 'The groups have different sizes, so the three types of sums of squares give different numbers. This report says which one you used.' : 'All groups have the same size, so the three types of sums of squares give the same numbers.',
  }
}

/** Which groups differ, as a sentence for a paper. Empty without a list of pairs */
export function pairsSentence({ compare, datasets }: CompareResult, settings: AnalysisSettings): string {
  const { pairs, correction } = compare
  if (!pairs.length) return ''
  const unit = withSpace(datasets[0].units.y)
  const surely = pairs.filter((pair) => pair.p < SURE).length
  const list = pairs.length > MOST_LISTED ? `${whole(surely)} of ${whole(pairs.length)} pairs differ (p < 0.05)` : pairs.map((pair) => `${pair.name.replace(' → ', ' and ')}: ${resultNumber(Math.abs(pair.difference), settings.decimals)}${unit}, ${pText(pair.p)}`).join('; ')
  return `Pairs: ${pairsName(settings.compare, correction)}. ${list}.`
}

