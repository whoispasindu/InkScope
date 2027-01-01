import { withUnit } from '../shared/analysisText.ts'
import { formatNumber } from '../shared/cells.ts'
import { STARS } from '../shared/compareWords.ts'
import type { AnalysisSettings, CompareResult } from '../shared/engine.ts'
import type { Chart, ChartParts, Line, Mark, Place, Shape, Stroke } from './charts.ts'
import { datasetName } from './report.ts'

/** How the picture of the groups is drawn */
export type GroupLook = 'box' | 'violin' | 'values'

/** A box of fewer values would hide how few there are. */
const LEAST_FOR_BOX = 5
/** More lines between pairs cannot be told apart. */
const MOST_PAIR_LINES = 300
const GRAY = '#6b7280'

/** With a few values or with pairs, every value is always drawn. */
export const canChooseLook = ({ datasets }: CompareResult, { compare }: AnalysisSettings) => compare.question !== 'pairs' && datasets.every((dataset) => (dataset.numbers?.count ?? 0) >= LEAST_FOR_BOX)

/** A place inside the group that is always the same for one row, so a point does not jump */
const spreadOf = (row: number) => ((row * 0.618034) % 1) - 0.5

/** The graphs of a comparison: the groups with the marks of the test, and the Q–Q plot. */
export function compareCharts(result: CompareResult, settings: AnalysisSettings, groupName: string, look: GroupLook, { base, units, allMarks }: ChartParts): Record<string, Chart> {
  const { datasets, compare } = result
  const { question, number } = settings.compare
  const [first, second] = compare.levels
  const isPairs = question === 'pairs'
  const half = second.length ? (0.84 / second.length) * 0.38 : Math.min(0.28, 0.1 + 0.07 * datasets.length)
  const lines: Line[] = []
  const shapes: Shape[] = []
  const marks: Mark[] = []
  const strokes: Stroke[] = []
  datasets.forEach((dataset, place) => {
    const at = compare.at[place]
    const { numbers, more } = dataset
    const few = !numbers || !more || numbers.count < LEAST_FOR_BOX
    const drawn = few || isPairs ? 'values' : look
    const across = (part: number, y: number | null, width: number) => y !== null && lines.push({ place, points: [[at - half * part, y], [at + half * part, y]], width, opacity: 1 })
    const block = (part: number, low: number, high: number): Place[] => [[at - half * part, low], [at + half * part, low], [at + half * part, high], [at - half * part, high]]
    if (numbers && more && drawn === 'box') {
      const { low, q1, median, q3, high } = more.box
      shapes.push({ place, points: block(1, q1, q3), opacity: 0.16, width: 1.5 })
      for (const [from, to] of [[q3, high], [q1, low]]) lines.push({ place, points: [[at, from], [at, to]], width: 1.5, opacity: 1 })
      across(0.4, high, 1.5)
      across(0.4, low, 1.5)
      across(1, median, 3)
    } else if (numbers && more && drawn === 'violin') {
      const { x, y } = more.violin
      const side = (sign: number): Place[] => y.map((height, i) => [at + sign * half * 1.25 * x[i], height])
      shapes.push({ place, points: [...side(1), ...side(-1).reverse()], opacity: 0.18, width: 1.3 }, { place, points: block(0.1, more.box.q1, more.box.q3), opacity: 0.75, width: 0 })
      across(0.42, more.box.median, 3)
    } else if (numbers) across(isPairs ? 0.5 : 0.95, isPairs ? numbers.mean : numbers.median, few ? 1.6 : 3)
    const wide = isPairs ? 0 : drawn === 'box' ? half : half * 1.4
    for (const mark of allMarks(place)) if (mark.state === 'excluded' || (mark.state === 'used' && drawn !== 'violin')) marks.push({ ...mark, x: at + wide * spreadOf(mark.row) })
  })
  const joins = isPairs && datasets.length === 2 ? pairLines(result) : []
  strokes.push(...joins)
  if (question === 'one') strokes.push({ id: 'number', points: [[-0.5, number], [0.5, number]], color: '#111111', width: 1.5, dash: '7 5', label: `${formatNumber(number)}${units.y && ` ${units.y}`}` })
  const brackets = compare.pairs.flatMap((pair, index) => (pair.level === null ? [] : [{ from: compare.at[pair.first!], to: compare.at[pair.second!], level: pair.level, text: pair.mark, pair: index }]))
  const normal = compare.places
  const edge = normal.reduce((most, { x }) => x.reduce((a, b) => Math.max(a, Math.abs(b)), most), 0)
  /** The Q–Q plot of pairs and of two factors is about all groups together, so its points have no group of their own. */
  const own = normal.length === datasets.length
  return {
    picture: {
      ...base, id: 'picture', label: `The values of each group${brackets.length ? ', with the marks of the test' : ''}`, height: 330, free: true, names: second.length ? first : datasets.map(datasetName), xKind: 'number',
      xTitle: groupName, yTitle: withUnit(settings.group ? datasets[0].y_name : 'Value', units.y), shown: datasets.map((_, place) => place), lines, shapes, marks, strokes, brackets, legend: second,
      include: [...datasets.flatMap(({ numbers }, place): Place[] => (numbers ? [[compare.at[place], numbers.min], [compare.at[place], numbers.max]] : [])), ...(question === 'one' ? [[0, number] as Place] : [])],
      note: pictureNote(result, settings, look, joins.length > 0, brackets.length > 0),
    },
    ...(normal.length ? {
      normal: {
        ...base, id: 'normal', label: 'The values against the places that a normal distribution expects', height: 300, free: true, aroundZero: true, xKind: 'number' as const, shown: own ? datasets.map((_, place) => place) : [],
        include: [[-edge, -edge], [edge, edge]] as Place[], xTitle: 'Expected for a normal distribution (SD)', yTitle: 'Measured (SD)', strokes: [{ id: 'expected', points: [[-edge, -edge], [edge, edge]] as Place[], color: GRAY, width: 1.4, dash: '6 5' }],
        marks: normal.flatMap(({ x, y, row }, group) => row.map((id, i): Mark => {
          const place = own ? group : Math.max(0, datasets.findIndex((dataset) => dataset.points.row.includes(id)))
          return { dataset: datasets[place], place, x: x[i], y: y[i], row: id, state: 'used' }
        })),
      },
    } : {}),
  }
}

/** A gray line from the first to the second value of each pair */
function pairLines({ datasets: [first, second], compare }: CompareResult): Stroke[] {
  const ends = new Map(second.points.row.map((row, i) => [row, second.points.y[i]]))
  const lines = first.points.row.flatMap((row, i): Stroke[] => {
    const end = ends.get(row)
    return end === undefined ? [] : [{ id: 'pair', points: [[compare.at[0], first.points.y[i]], [compare.at[1], end]], color: GRAY, width: 1.1, opacity: 0.6, under: true }]
  })
  return lines.length > MOST_PAIR_LINES ? [] : lines
}

function pictureNote(result: CompareResult, settings: AnalysisSettings, look: GroupLook, joined: boolean, marked: boolean): string {
  const { pairs } = result.compare
  const drawn = settings.compare.question === 'pairs' ? `${joined ? 'Each gray line is one pair. ' : ''}The thick lines are the means.`
    : !canChooseLook(result, settings) ? 'A group with fewer than five values shows every value and the median, not a box.'
      : { box: 'Box: the middle half of the values, with the median. Thin lines: up to 1.5 times the box height.', violin: 'The width shows where the values are. Dark bar: the middle half. Line: the median.', values: 'Every value, with the median.' }[look]
  const hidden = pairs.some((pair) => pair.first !== null && pair.level === null)
  const about = marked ? `${STARS}. The marks follow the test.${hidden ? ' Pairs without a clear difference have no mark here.' : ''}`
    : !settings.compare.test ? 'There are no marks, because no test is chosen.' : !pairs.length ? '' : hidden ? 'No pair differs clearly, so there are no marks.' : 'These pairs are means over several groups, so they have no marks here.'
  return `${drawn} ${about}`.trim()
}
