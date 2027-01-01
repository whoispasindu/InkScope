import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canHaveLegend, canHaveMarks, isXY } from '../../src/shared/figure/curves.ts'
import { layoutFigure } from '../../src/shared/figure/figureLayout.ts'
import { figureMarks, movedMarks, pairMarks } from '../../src/shared/figure/figureMarks.ts'
import { nearestPoint, partAt, pointPlace } from '../../src/shared/figure/hitTest.ts'
import { paintCurves } from '../../src/shared/figure/paintCurves.ts'
import { INK, PT } from '../../src/shared/figure/units.ts'
import { describePoint } from '../../src/shared/graph/describePoint.ts'
import { calculatedPart, mergeChanges } from '../../src/shared/graph/editor.ts'
import { caption } from '../../src/shared/graph/panel/caption.ts'
import { linkMarks } from '../../src/shared/graph/linkMarks.ts'
import { makeAxis, makeCurve, makeDrawing, makeSettings, makeStyle } from './makeGraph.js'

const box = { low: 10, q1: 20, median: 30, q3: 40, high: 50, mean: 32 }
const group = (place, more = {}) => ({ key: `=${'ABC'[place]}`, name: 'ABC'[place], at: place, half: 0.3, count: 9, single: false, box, violin: null, ...more })
const curve = (place, more) => makeCurve({ key: `=${'ABC'[place]}`, name: 'ABC'[place], column: 'c2', points: 9, style: makeStyle({ size: 2, width: 1 }), x: [place - 0.1], y: [45], row_id: [place + 1], groups: [group(place, more)] })
const names = makeAxis({ kind: 'names', low: -0.5, high: 2.5, ticks: [0, 1, 2].map((at) => ({ at, text: 'ABC'[at] })), small_ticks: [] })
const pair = (first, second, p, level, mark) => ({ first: `=${'ABC'[first]}`, second: `=${'ABC'[second]}`, name: `${'ABC'[first]} → ${'ABC'[second]}`, p, mark, from: first, to: second, level })
const welch = { question: 'many', test: 'welch_anova', side: 'two', squares: 2 }
const marks = { analysis: 'r1', settings: { compare: welch }, correction: 'games_howell', problem: '', pairs: [pair(0, 1, 0.2, 0, 'n.s.'), pair(0, 2, 0.0001, 1, '***'), pair(1, 2, 0.02, 0, '*')], top: 50 }
const settings = makeSettings({ kind: 'box', group: 'c1', fits: ['r1'] })
const drawing = makeDrawing({ curves: [curve(0), curve(1), curve(2)], x_axis: names, marks })
const layout = layoutFigure(settings, drawing)

test('which graphs have number axes, marks and a legend', () => {
  assert.deepEqual(['line', 'column', 'histogram', 'box', 'violin', 'values'].map((kind) => [isXY(kind), canHaveMarks(kind), canHaveLegend({ kind, second: '' }), canHaveLegend({ kind, second: 'c3' })]), [
    [true, false, true, true], [false, true, false, false], [false, false, false, false], [false, true, false, true], [false, true, false, true], [false, true, false, true],
  ])
})

test('marks stand in rows above the data, between their groups', () => {
  const [first, wide, last] = pairMarks(settings, drawing, layout)
  const y = (mark) => mark.ends[1][1]
  assert.equal(y(first), y(last))
  assert.ok(Math.abs(y(first) - y(wide) - layout.fontSize * 1.45) < 1e-9)
  assert.ok(y(first) <= layout.y(50) - 2.2 + 1e-9)
  assert.deepEqual([wide.ends[1][0], wide.ends[1][2]], [layout.x(0) + 0.4, layout.x(2) - 0.4])
  assert.deepEqual([first, wide, last].map(({ text }) => text.text), ['n.s.', '***', '*'])
  const numbers = pairMarks({ ...settings, marks: { ...settings.marks, text: 'p' } }, drawing, layout)
  assert.deepEqual(numbers.map(({ text }) => text.text), ['p = 0.200', 'p < 0.001', 'p = 0.020'])
})

test('marks never leave the axes, also when the data reach the top', () => {
  const high = { ...drawing, marks: { ...marks, top: 100 } }
  for (const { ends, text } of pairMarks(settings, high, layout)) {
    assert.ok(ends[1][1] - layout.fontSize >= layout.plot.top - 0.01)
    assert.ok(text.y > layout.plot.top)
  }
})

test('the legend never covers a mark if another corner is free', () => {
  const sides = makeSettings({ ...settings, second: 'c3' })
  const low = [curve(0), curve(1), curve(2)].map((one) => ({ ...one, name: 'A long name', groups: one.groups.map((item) => ({ ...item, box: { ...box, low: 40, q1: 42, median: 45, q3: 48, high: 50 } })) }))
  const found = layoutFigure(sides, { ...drawing, curves: low })
  for (const { ends } of pairMarks(sides, { ...drawing, curves: low }, found)) {
    const [left, y, right] = ends[1]
    assert.ok(found.legend.y > y || found.legend.y + found.legend.height < y - found.fontSize || found.legend.x > right || found.legend.x + found.legend.width < left)
  }
})

test('no marks without a pair that has one', () => {
  for (const none of [null, { ...marks, pairs: [] }, { ...marks, pairs: marks.pairs.map((one) => ({ ...one, level: null })) }]) assert.deepEqual(pairMarks(settings, { ...drawing, marks: none }, layout), [])
})

test('the final figure gets the same lines, also in a panel of a page', () => {
  const found = figureMarks(settings, drawing, layout)
  assert.equal(found.marks.ends.length, 9)
  const moved = movedMarks(found, 10, 20)
  assert.ok(Math.abs(moved.marks.ends[0][0] - found.marks.ends[0][0] - 10) < 0.011)
  assert.ok(Math.abs(moved.marks.ends[0][1] - found.marks.ends[0][1] - 20) < 0.011)
})

test('a point comes before the box around it, and a mark opens its settings', () => {
  const at = (x, y) => ({ x: layout.x(x), y: layout.y(y) })
  assert.deepEqual(nearestPoint(settings, drawing, layout, at(0.9, 45), 1.5, null), { curve: 1, point: 0 })
  const hit = nearestPoint(settings, drawing, layout, at(1.1, 25), 1.5, null)
  assert.deepEqual(hit, { curve: 1, point: 0, group: true })
  assert.deepEqual(pointPlace(settings, drawing, layout, hit), { x: layout.x(1), y: layout.y(30) })
  assert.equal(nearestPoint(settings, drawing, layout, at(0.5, 25), 1.5, null), null)
  const [{ ends }] = pairMarks(settings, drawing, layout)
  assert.equal(partAt(settings, drawing, layout, { x: (ends[1][0] + ends[1][2]) / 2, y: ends[1][1] - 1 }), 'marks')
})

test('a box tells its numbers, and a point its value', () => {
  const table = { columns: [{ id: 'c1', name: 'Group', unit: '' }, { id: 'c2', name: 'Mass', unit: 'g' }] }
  const told = describePoint(settings, drawing, table, { curve: 0, point: 0, group: true })
  assert.equal(told.name, 'A')
  assert.deepEqual(told.rows.map(([name]) => name), ['Median', 'Q1 to Q3', 'n', 'Mean', 'Thin lines'])
  assert.match(told.rows[1][1], /^20 to 40 g$/)
  const value = describePoint(settings, drawing, table, { curve: 0, point: 0 })
  assert.deepEqual(value.rows[0], ['Value', '45 g'])
})

test('the caption says what is drawn, n, the test, the correction and the stars', () => {
  assert.equal(
    caption(settings, { ...drawing, curves: drawing.curves.map((one) => ({ ...one, x: Array(9).fill(0) })) }),
    'Boxes show the median and the middle half of the values. Thin lines reach the last value inside 1.5 times the box height. Every point is one value. n = 9 (A), 9 (B) and 9 (C). Welch’s ANOVA, then Games–Howell test: *** p < 0.001, * p < 0.05, n.s. not significant.',
  )
  assert.match(caption(settings, drawing), /Points are some of the values\./)
  const less = { ...drawing, marks: { ...marks, pairs: [{ ...marks.pairs[0], level: null }, ...marks.pairs.slice(1)] } }
  assert.match(caption(settings, less), /\* p < 0\.05\. Pairs without a mark are not significant\.$/)
  const chosen = { ...drawing, marks: { ...marks, pairs: [marks.pairs[0], { ...marks.pairs[1], level: null }, marks.pairs[2]] } }
  assert.match(caption(settings, chosen), /Only some of the tested pairs have a mark\.$/)
  assert.match(caption({ ...settings, boxes: { ...settings.boxes, points: 'none' } }, drawing), /Values outside the thin lines are not drawn\./)
  const few = { ...drawing, marks: null, curves: [curve(0, { single: true, count: 1 })] }
  assert.equal(caption({ ...settings, boxes: { ...settings.boxes, mean: true } }, few), 'Lines show the median. Every point is one value. The plus sign is the mean. n = 1 (A).')
})

test('the caption of two factors names the type of the sums of squares', () => {
  const factors = { ...marks, settings: { compare: { question: 'factors', test: 'two_way', side: 'two', squares: 2 } }, correction: 'holm' }
  assert.match(caption(settings, { ...drawing, marks: factors }), /Two-way ANOVA \(Type II\), then comparisons of the cell means with Holm correction: /)
})

test('a graph shows the marks of one comparison, and keeps its other reports', () => {
  const reports = [{ id: 'a', kind: 'line' }, { id: 'b', kind: 'compare' }, { id: 'c', kind: 'compare' }]
  assert.deepEqual(linkMarks(['a', 'b'], reports, 'c'), { fits: ['a', 'c'], marks: { show: 'auto', chosen: [] } })
  assert.deepEqual(linkMarks(['a', 'b'], reports, '').fits, ['a'])
})

test('only what changes the calculation asks the engine again', () => {
  const styled = mergeChanges(settings, { styles: { '=A': makeStyle({ color: '#111111' }) } })
  assert.equal(calculatedPart(styled), calculatedPart(settings))
  for (const change of [{ boxes: { reach: 'all' } }, { marks: { show: 'all' } }, { second: 'c3' }, { page: { height: 60 } }]) assert.notEqual(calculatedPart(mergeChanges(settings, change)), calculatedPart(settings))
  const line = makeSettings()
  assert.equal(calculatedPart(mergeChanges(line, { page: { height: 60 } })), calculatedPart(line))
})

/** Writes down every path that is filled or drawn. */
function paintedPaths(kind, more, groups = drawing) {
  const painted = []
  let path = []
  const write = (letter) => (...numbers) => void path.push([letter, ...numbers])
  const pen = {
    globalAlpha: 1, save() {}, restore() {}, clip() {}, setLineDash() {}, beginPath: () => void (path = []), closePath: write('z'), moveTo: write('M'), lineTo: write('L'), rect: write('R'), arc: write('A'),
    fill: () => painted.push({ what: 'fill', color: pen.fillStyle, light: pen.globalAlpha, path }), stroke: () => painted.push({ what: 'stroke', color: pen.strokeStyle, width: pen.lineWidth, path }),
  }
  const look = { ...settings, kind, boxes: { ...settings.boxes, ...more } }
  paintCurves(new Proxy(pen, { get: (target, name) => target[name] ?? (() => undefined) }), look, groups, layoutFigure(look, groups))
  return painted
}

test('boxes have a light inside, and their lines lie over the points', () => {
  const painted = paintedPaths('box', { mean: true })
  assert.deepEqual([painted[0].what, painted[0].light, painted[0].path.length], ['fill', 0.18, 1])
  const median = painted.filter(({ what, path }) => what === 'stroke' && path.length === 2 && path[0][2] === path[1][2] && path[0][2] === layout.y(30))
  assert.equal(median.length, 3)
  assert.ok(Math.abs(median[0].width - PT * 1.8) < 1e-9)
  assert.deepEqual([median[0].path[0][1], median[0].path[1][1]], [layout.x(0) - (layout.x(0.3) - layout.x(0)), layout.x(0) + (layout.x(0.3) - layout.x(0))])
  assert.equal(painted.filter(({ color }) => color === INK).length, 3)
  assert.ok(painted.every(({ path }) => path.every((part) => part.slice(1).every(Number.isFinite))))
})

test('a violin ends where its values end, and the lines inside are as wide as it is', () => {
  const violin = { x: [0.5, 1, 0.5], y: [10, 30, 50] }
  const one = { ...drawing, curves: [curve(0, { violin })] }
  const wide = layout.x(0.3) - layout.x(0)
  const [inside] = paintedPaths('violin', {}, one)
  assert.equal(inside.path.length, 7)
  const lines = paintedPaths('violin', { inside: 'lines' }, one).find(({ path }) => path.length === 6 && path.every(([letter], i) => letter === 'ML'[i % 2])).path
  assert.ok(Math.abs(lines[1][1] - lines[0][1] - 2 * wide * 0.75) < 1e-9) // Q1 is half way from 0.5 to 1.
  assert.ok(Math.abs(lines[3][1] - lines[2][1] - 2 * wide) < 1e-9)
  assert.ok(paintedPaths('violin', { inside: 'box' }, one).some(({ color }) => color === '#ffffff'))
})

test('a group with a few values has a median but no box', () => {
  const painted = paintedPaths('box', { points: 'all' }, { ...drawing, curves: [curve(0, { single: true })] })
  assert.ok(painted.every(({ path }) => path.every(([letter]) => letter !== 'R')))
  assert.ok(painted.some(({ width }) => Math.abs(width - PT * 1.8) < 1e-9))
})
