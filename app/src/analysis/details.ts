import { resultNumber, valueWithError, withUnit } from '../shared/analysisText.ts'
import { curveWords } from '../shared/curveWords.ts'
import { compareTables } from './compareTables.ts'
import type { AnalysisResult, AnalysisSettings, CurveDataset, FittedParameter, FoundPeak, PeaksDataset, SmoothDataset, Table } from '../shared/engine.ts'
import { whole } from '../shared/text.ts'
import type { Head } from './tables.ts'

/** A table about one dataset, for example with a row for each peak */
export interface DetailTable {
  heads: Head[]
  rows: { name: string; tip?: string; cells: string[]; peak?: FoundPeak; /** The place of two groups that have a mark in the picture */ pair?: number }[]
}

const STATES: Record<FittedParameter['state'], string> = { found: 'Found', fixed: 'Fixed by you', limit: 'At its limit', calculated: 'Calculated', none: 'Not found' }

/** The tables of one dataset, by the name of their section */
export function detailTables(result: AnalysisResult, place: number, settings: AnalysisSettings, table: Table): Record<string, DetailTable> {
  switch (result.kind) {
    case 'curve':
      return { parameters: parameterTable(result.datasets[place], settings) }
    case 'peaks':
      return { peaks: peakTable(result.datasets[place], settings.decimals) }
    case 'smooth':
      return { changes: changeTable(result.datasets[place], settings.decimals) }
    case 'compare':
      return compareTables(result, settings, table)
    default:
      return {}
  }
}

function parameterTable({ more }: CurveDataset, { curve, decimals }: AnalysisSettings): DetailTable {
  const show = (value: number | null) => resultNumber(value, decimals)
  const words = curveWords(curve).parameters
  return {
    heads: [{ text: 'Parameter' }, { text: 'Value' }, { text: 'SE', tip: 'Standard error' }, { text: '95 % ±', tip: 'Half of the 95 % confidence interval' }, { text: 'Start', tip: 'Where the search began' }, { text: 'State' }],
    rows: (more?.parameters ?? []).map(({ name, unit, value, se, ci95, start, state }) => ({
      name: withUnit(name, unit), tip: words[name], cells: [show(value), show(se), show(ci95), state === 'calculated' ? '' : resultNumber(start), STATES[state]],
    })),
  }
}

function peakTable({ more, units }: PeaksDataset, decimals: number): DetailTable {
  const isFitted = Boolean(more?.fit)
  return {
    heads: [
      { text: 'Peak' },
      { text: withUnit('Position', units.x), tip: isFitted ? 'Center of the fitted peak' : 'The highest point of the curve' },
      { text: withUnit('Height', units.y), tip: 'From the baseline to the top' },
      { text: withUnit('Width', units.x), tip: 'At half of the height (FWHM)' },
      { text: withUnit('Area', units.area), tip: isFitted ? 'Under the fitted peak' : 'Between the curve and the baseline, from valley to valley' },
      { text: 'Share (%)', tip: 'Part of the area of all peaks' },
    ],
    rows: (more?.peaks ?? []).map((peak, i) => ({
      name: `Peak ${i + 1}${peak.added === null ? '' : ' (added by you)'}`, peak,
      cells: [...(['x', 'height', 'width', 'area'] as const).map((key) => (peak[key] === null ? 'Overlaps' : valueWithError(peak[key], peak.errors?.[key] ?? null, decimals))), peak.share?.toFixed(1) ?? '–'],
    })),
  }
}

function changeTable({ numbers, units }: SmoothDataset, decimals: number): DetailTable {
  if (!numbers) return { heads: [], rows: [] }
  const show = (value: number | null) => resultNumber(value, decimals)
  const { count, raw_highest, raw_lowest, highest, lowest, noise, baseline_low, baseline_high } = numbers
  return {
    heads: [{ text: '' }, { text: 'Measured' }, { text: 'New curve' }],
    rows: [
      { name: withUnit('Highest value', units.y), cells: [show(raw_highest), show(highest)] },
      { name: withUnit('Lowest value', units.y), cells: [show(raw_lowest), show(lowest)] },
      { name: 'Points', cells: [whole(count), whole(count)] },
      { name: withUnit('Noise removed (SD)', units.y), cells: ['', show(noise)] },
      { name: withUnit('Baseline, from and to', units.y), cells: ['', baseline_low === null ? '–' : `${show(baseline_low)} to ${show(baseline_high)}`] },
    ],
  }
}
