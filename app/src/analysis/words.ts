import { limitText, resultNumber, resultX } from '../shared/analysisText.ts'
import { curveWords, parameterList } from '../shared/curveWords.ts'
import { pairsSentence, testFinding } from './compareSentences.ts'
import type { AnalysisResult, AnalysisSettings, Dataset, Table } from '../shared/engine.ts'
import { SHAPE_NAMES, signalText } from '../shared/signalWords.ts'
import { many, whole } from '../shared/text.ts'

/** “Strain from 0 to 100 %”, “Rows 1 to 20” or “All rows” */
export function rangeText(settings: AnalysisSettings, dataset: Dataset | undefined): string {
  if (settings.range === 'rows') return `Rows ${whole(settings.start)} to ${whole(settings.end)}`
  if (settings.range === 'all') return 'All rows'
  const kind = dataset?.x_kind ?? 'number'
  const unit = dataset?.units.x ? ` ${dataset.units.x}` : ''
  return `${dataset?.x_name || 'X'} from ${limitText(settings.start, kind)} to ${limitText(settings.end, kind)}${unit}`
}

function excludedText({ excluded }: Dataset): string {
  if (!excluded.length) return ''
  const reasons = [...new Set(excluded.map((point) => point.reason))].join('; ')
  return ` ${excluded.length === 1 ? 'One point was' : `${whole(excluded.length)} points were`} excluded: ${reasons}.`
}

/** The result of one dataset, or of a whole comparison, as a sentence for a paper. Empty without a result. `section` is the part of a comparison. */
export function sentence(result: AnalysisResult, place: number, settings: AnalysisSettings, table: Table, section = 'result'): string {
  if (result.kind === 'compare') {
    if (section === 'pairs') return pairsSentence(result, settings)
    const words = testFinding(result, settings, table)?.words
    return words ? `${words}${result.datasets.map(excludedText).join('')}` : ''
  }
  const dataset = result.datasets[place]
  if (!dataset?.numbers) return ''
  const show = (value: number) => resultNumber(value, settings.decimals)
  const twin = !settings.group && result.datasets.some((other) => other !== dataset && other.name === dataset.name)
  const who = `${table.name}, ${dataset.name}${twin ? ` (column ${dataset.letter})` : ''}`
  const { units, x_kind } = dataset
  const unit = (text: string) => (text ? ` ${text}` : '')
  const x = (value: number) => resultX(value, x_kind, settings.decimals) + unit(units.x)
  const range = settings.range === 'all' ? '' : ` Range used: ${rangeText(settings, dataset)}.`
  const end = range + excludedText(dataset)
  const how = signalText(settings.signal, dataset.key)
  const made = `${how[0].toUpperCase()}${how.slice(1)}.`
  switch (result.kind) {
    case 'statistics': {
      const { mean, sd, count } = result.datasets[place].numbers!
      return `${who}: ${show(mean)}${sd === null ? '' : ` ± ${show(sd)}`}${unit(units.y)} (mean${sd === null ? '' : ' ± SD'}, n = ${whole(count)}).${end}`
    }
    case 'line': {
      const { slope, slope_se, intercept, r2, count } = result.datasets[place].numbers!
      return `${who}: y = ${show(slope)}·x ${intercept < 0 ? '−' : '+'} ${show(Math.abs(intercept))} (slope ${show(slope)} ± ${show(slope_se)}${unit(units.slope)} SE, R² = ${r2 === null ? 'not defined' : r2.toFixed(4)}, n = ${whole(count)}).${end}`
    }
    case 'area': {
      const { area, x_from, x_to, count } = result.datasets[place].numbers!
      return `${who}: area under the curve ${show(area)}${unit(units.area)}, from ${show(x_from)} to ${x(x_to)} (trapezoidal rule, n = ${whole(count)}).${excludedText(dataset)}`
    }
    case 'highest': {
      const { y, x: at } = result.datasets[place].numbers!
      return `${who}: highest value ${show(y)}${unit(units.y)} at ${x(at)}.${end}`
    }
    case 'curve': {
      const { numbers, more } = result.datasets[place]
      const { inText, equation } = curveWords(settings.curve)
      const weights = { same: '', counts: ' Weights: 1 / Y.', relative: ' Weights: 1 / Y².' }[settings.curve.weights]
      return `${who}: ${inText}, ${equation}, with ${parameterList(more!.parameters, settings.decimals)} (value ± SE, R² = ${numbers!.r2?.toFixed(5) ?? 'not defined'}, n = ${whole(numbers!.count)}).${weights}${end}`
    }
    case 'peaks': {
      const { peaks, highest_x, r2 } = result.datasets[place].numbers!
      const fitted = r2 === null ? '' : `, fitted together as ${SHAPE_NAMES[settings.signal.shape]} ${peaks === 1 ? 'peak' : 'peaks'} (R² = ${r2.toFixed(4)})`
      return `${who}: ${many(peaks, 'peak')}${fitted}. The highest is at ${x(highest_x)}. ${made}${end}`
    }
    case 'smooth': {
      const { lost, noise } = result.datasets[place].numbers!
      return `${who}: ${made[0].toLowerCase()}${made.slice(1)}${noise === null ? '' : ` Smoothing made the highest value ${lost.toFixed(1)} % lower.`}${end}`
    }
  }
}
