import type { DrawnMarks, Drawing, GraphSettings } from '../../engine.ts'
import { MARK_WORDS, pairsName, testName } from '../../compareWords.ts'
import { joinWords, whole } from '../../text.ts'
import { curveStyle } from '../../figure/curves.ts'

const REACH = { near: 'the last value inside 1.5 times the box height', all: 'the smallest and the largest value', most: 'the 5th and the 95th percentile' }
const INSIDE = { box: '. The dark bar is the middle half of the values, and the white line is the median.', lines: '. The lines are the median and the quartiles.', none: '.' }
const SURE = 0.05

/** What the boxes, the violins and the points show, with n of each group */
export function groupText(settings: GraphSettings, drawing: Drawing): string {
  const { kind, boxes } = settings
  const curves = drawing.curves.filter((curve) => curveStyle(settings, curve).show)
  const groups = curves.flatMap((curve) => curve.groups).toSorted((a, b) => a.at - b.at)
  const few = groups.filter((group) => group.single).length
  const parts: string[] = []
  if (kind === 'values' || few === groups.length) parts.push('Lines show the median.')
  else {
    parts.push(kind === 'box' ? `Boxes show the median and the middle half of the values. Thin lines reach ${REACH[boxes.reach]}.` : `The width of each shape shows where the values are${INSIDE[boxes.inside]}`)
    if (few) parts.push('Very small groups show only their values and the median.')
  }
  const every = kind === 'values' || boxes.points === 'all' || few === groups.length
  const some = curves.some((curve) => curve.x.length < curve.groups.reduce((sum, group) => sum + group.count, 0))
  if (every) parts.push(some ? 'Points are some of the values.' : 'Every point is one value.')
  else if (boxes.points === 'outside' && curves.some((curve) => curve.x.length)) parts.push('Points are the values outside the thin lines.')
  else if (boxes.points === 'none' && kind === 'box' && boxes.reach !== 'all') parts.push('Values outside the thin lines are not drawn.')
  if (boxes.mean) parts.push('The plus sign is the mean.')
  if (groups.length) parts.push(`n = ${joinWords(groups.map((group) => `${whole(group.count)} (${group.name})`))}.`)
  return parts.join(' ')
}

/** The test behind the marks: “Welch’s ANOVA, then Games–Howell test” */
export function markTest({ settings: { compare }, correction }: DrawnMarks): string {
  const type = compare.question === 'factors' ? ` (Type ${'I'.repeat(compare.squares)})` : ''
  const side = compare.side === 'two' ? '' : ' (one-sided)'
  const several = compare.question === 'many' || compare.question === 'again' || compare.question === 'factors'
  return `${testName(compare)}${type}${side}${several ? `, then ${pairsName(compare, correction)}` : ''}`
}

/** The test, the correction and what the marks mean. Empty without marks. */
export function marksText(settings: GraphSettings, marks: DrawnMarks | null): string {
  const shown = marks?.pairs.filter((pair) => pair.level !== null) ?? []
  if (!marks || !shown.length) return ''
  const words = settings.marks.text === 'stars' ? `: ${Object.keys(MARK_WORDS).filter((mark) => shown.some((pair) => pair.mark === mark)).map((mark) => MARK_WORDS[mark]).join(', ')}` : ''
  const hidden = marks.pairs.filter((pair) => pair.level === null && pair.from !== null && pair.to !== null)
  const rest = !hidden.length ? '' : hidden.every((pair) => pair.p >= SURE) ? ' Pairs without a mark are not significant.' : ' Only some of the tested pairs have a mark.'
  return ` ${markTest(marks)}${words}.${rest}`
}
