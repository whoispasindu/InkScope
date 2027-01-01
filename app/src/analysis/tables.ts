import { resultNumber, resultX, valueWithError, withUnit } from '../shared/analysisText.ts'
import type { AnalysisResult, Dataset } from '../shared/engine.ts'
import { whole } from '../shared/text.ts'

export interface Head {
  text: string
  /** An explanation for the mouse */
  tip?: string
}

/** A table with one row for each dataset. The first heading is that of the names. */
export interface ReportTable {
  heads: Head[]
  /** In the order of the datasets, without their names */
  rows: string[][]
}

const NAME: Head = { text: 'Dataset' }
const EXCLUDED: Head = { text: 'Excluded', tip: 'Values with a reason not to use them' }
const N: Head = { text: 'N', tip: 'How many values were used' }

type Units = Dataset['units']

/** A unit stands in a heading or beside an axis only if all datasets have it. Otherwise it is empty here. */
export function commonUnits({ datasets }: AnalysisResult): Units {
  const common = (name: keyof Units) => (datasets.every(({ units }) => units[name] === datasets[0].units[name]) ? (datasets[0]?.units[name] ?? '') : '')
  return { x: common('x'), y: common('y'), slope: common('slope'), area: common('area') }
}

/** False if the numbers of the datasets cannot be compared. Then the names of the datasets show their units. */
export const sameUnits = ({ datasets }: AnalysisResult) => datasets.every(({ units }) => units.y === datasets[0].units.y && units.x === datasets[0].units.x)

/** All numbers of a report, by the name of their section. A dataset without a result has only dashes. */
export function reportTables(result: AnalysisResult, decimals: number): Record<string, ReportTable> {
  const units = commonUnits(result)
  const show = (value: number | null) => resultNumber(value, decimals)
  const table = <D extends { numbers: object | null }>(datasets: D[], heads: Head[], cells: (dataset: D, numbers: NonNullable<D['numbers']>) => string[]): ReportTable => ({
    heads: [NAME, ...heads],
    rows: datasets.map((dataset) => (dataset.numbers ? cells(dataset, dataset.numbers) : heads.map(() => '–'))),
  })
  const x = withUnit('X', units.x)
  switch (result.kind) {
    case 'statistics':
      return {
        numbers: table(
          result.datasets,
          [N, { text: withUnit('Mean', units.y) }, { text: 'SD', tip: 'Standard deviation of a sample, with n − 1' }, { text: 'SE', tip: 'SD divided by the square root of N' }, { text: '95 % ±', tip: 'Half of the 95 % confidence interval of the mean, from Student’s t' }, EXCLUDED],
          ({ excluded }, { count, mean, sd, se, ci95 }) => [whole(count), show(mean), show(sd), show(se), show(ci95), whole(excluded.length)],
        ),
        quartiles: table(
          result.datasets,
          [{ text: 'Smallest' }, { text: 'Q1' }, { text: 'Median' }, { text: 'Q3' }, { text: 'Largest' }],
          (_, { min, q1, median, q3, max }) => [min, q1, median, q3, max].map(show),
        ),
      }
    case 'line':
      return {
        numbers: table(
          result.datasets,
          [{ text: withUnit('Slope', units.slope) }, { text: 'SE', tip: 'Standard error of the slope' }, { text: '95 % ±', tip: 'Half of the 95 % confidence interval of the slope' }, { text: withUnit('Intercept', units.y) }, { text: 'SE', tip: 'Standard error of the intercept' }, { text: '95 % ±', tip: 'Half of the 95 % confidence interval of the intercept' }],
          (_, { slope, slope_se, slope_ci95, intercept, intercept_se, intercept_ci95 }) => [slope, slope_se, slope_ci95, intercept, intercept_se, intercept_ci95].map(show),
        ),
        quality: table(
          result.datasets,
          [N, { text: withUnit('Residual SD', units.y), tip: 'Typical distance of a point from the line' }, { text: 'R²', tip: 'How much of the spread in Y the line explains. 1 is all of it.' }, { text: 'Adjusted R²', tip: 'R², corrected for the number of points' }, EXCLUDED],
          ({ excluded }, { count, residual_sd, r2, adjusted_r2 }) => [whole(count), show(residual_sd), r2?.toFixed(5) ?? '–', adjusted_r2?.toFixed(5) ?? '–', whole(excluded.length)],
        ),
      }
    case 'area':
      return {
        numbers: table(
          result.datasets,
          [N, { text: `From ${x}` }, { text: `To ${x}` }, { text: withUnit('Area', units.area) }, EXCLUDED],
          ({ excluded }, { count, x_from, x_to, area }) => [whole(count), show(x_from), show(x_to), show(area), whole(excluded.length)],
        ),
      }
    case 'highest':
      return {
        numbers: table(
          result.datasets,
          [{ text: withUnit('Highest', units.y) }, { text: `At ${x}` }, { text: 'Row' }, { text: 'Same value', tip: 'How many points share this highest value. The first one is shown.' }, N, EXCLUDED],
          ({ x_kind, excluded }, { y, x: at, row, same, count }) => [show(y), resultX(at, x_kind, decimals), whole(row), same === 1 ? 'Once' : `${whole(same)} times`, whole(count), whole(excluded.length)],
        ),
        beside: table(
          result.datasets,
          [{ text: 'Point before' }, { text: 'Highest' }, { text: 'Point after' }],
          (_, { before, y, after }) => [before === null ? 'First point' : show(before), show(y), after === null ? 'Last point' : show(after)],
        ),
      }
    case 'curve': {
      const parameters = result.datasets.find((dataset) => dataset.numbers)?.more?.parameters ?? []
      const r2Text = (value: number | null) => value?.toFixed(5) ?? '–'
      return {
        all: table(
          result.datasets,
          [...parameters.map(({ name, unit }) => ({ text: withUnit(name, unit), tip: 'The value and its standard error' })), { text: 'R²' }, N],
          ({ more }, { r2, count }) => [...more!.parameters.map(({ value, se }) => valueWithError(value, se, decimals)), r2Text(r2), whole(count)],
        ),
        quality: table(
          result.datasets,
          [N, { text: withUnit('Residual SD', units.y), tip: 'Typical distance of a point from the curve' }, { text: 'R²', tip: 'How much of the spread in Y the curve explains. 1 is all of it.' }, { text: 'Adjusted R²', tip: 'R², corrected for the number of points and parameters' }, { text: 'Steps', tip: 'How many steps the search needed' }, EXCLUDED],
          ({ excluded }, { count, residual_sd, r2, adjusted_r2, steps }) => [whole(count), show(residual_sd), r2Text(r2), r2Text(adjusted_r2), whole(steps), whole(excluded.length)],
        ),
      }
    }
    case 'compare':
      return {
        groups: table(
          result.datasets,
          [N, { text: 'Missing', tip: 'Rows without a value' }, { text: withUnit('Mean', units.y) }, { text: 'SD', tip: 'Standard deviation of a sample, with n − 1' }, { text: 'Median' }, { text: 'Q1 to Q3', tip: 'The middle half of the values' }, EXCLUDED],
          ({ missing, excluded }, { count, mean, sd, median, q1, q3 }) => [whole(count), whole(missing), show(mean), show(sd), show(median), `${show(q1)} to ${show(q3)}`, whole(excluded.length)],
        ),
      }
    case 'peaks':
      return {
        all: table(
          result.datasets,
          [{ text: 'Peaks' }, { text: withUnit('Highest peak at', units.x) }, { text: withUnit('Its height', units.y) }, { text: withUnit('Area of all peaks', units.area) }, N, EXCLUDED],
          ({ excluded }, { peaks, highest_x, highest, area, count }) => [whole(peaks), show(highest_x), show(highest), show(area), whole(count), whole(excluded.length)],
        ),
      }
    case 'smooth':
      return {
        all: table(
          result.datasets,
          [{ text: withUnit('Highest', units.y), tip: 'Of the new curve' }, { text: withUnit('Lowest', units.y), tip: 'Of the new curve' }, { text: withUnit('Noise removed', units.y), tip: 'As a standard deviation' }, N, EXCLUDED],
          ({ excluded }, { highest, lowest, noise, count }) => [show(highest), show(lowest), show(noise), whole(count), whole(excluded.length)],
        ),
      }
  }
}
