import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dateAxis, niceStep, numberAxis, roundToAxis } from '../../src/analysis/axis.ts'
import { reportCharts, shownPlaces } from '../../src/analysis/charts.ts'
import { reportTables, sameUnits } from '../../src/analysis/tables.ts'
import { rangeText, sentence } from '../../src/analysis/words.ts'
import { curveAnalysis } from '../../src/graph/curveAnalysis.ts'
import { firstAnalysis, newAnalysis } from '../../src/shared/analysisKinds.ts'
import { mainNumbers, resultNumber, resultX } from '../../src/shared/analysisText.ts'
import { dateText } from '../../src/shared/cells.ts'
import { dateFieldText, readDate } from '../../src/shared/graph/panel/units.ts'
import { describePoint } from '../../src/shared/graph/describePoint.ts'
import { caption } from '../../src/shared/graph/panel/caption.ts'
import { layoutFigure } from '../../src/shared/figure/figureLayout.ts'
import { nearestPoint, pointPlace } from '../../src/shared/figure/hitTest.ts'
import { makeCurve, makeDrawing, makeSettings, makeStyle } from './makeGraph.js'

const table = { id: '000000000001', name: 'Gels', columns: [] }
const none = { x: [], y: [], row: [] }
const units = { x: '%', y: 'kPa', slope: 'kPa/%', area: 'kPa·%' }
const dataset = (changes) => ({
  key: 'c2', name: 'Gel A', letter: 'B', y: 'c2', x: 'c1', units, x_name: 'Strain', x_kind: 'number', y_name: 'Gel A', problem: '', numbers: null, missing: 0, excluded: [],
  points: { x: [0, 10], y: [0, 36], row: [1, 2] }, outside: none, more: null, ...changes,
})
const lineNumbers = { count: 11, slope: 1.616364, slope_se: 0.094, slope_ci95: 0.213, intercept: -16.18, intercept_se: 5.6, intercept_ci95: 12.6, residual_sd: 9.89, r2: 0.97031, adjusted_r2: 0.96695, x_low: 0, x_high: 100 }
const statistics = { count: 3, mean: 12, sd: 2, variance: 4, se: 1.1547, ci95: 4.968, min: 10, q1: 11, median: 12, q3: 13, max: 14 }
const gone = { row: 4, x: 4, y: 16, reason: 'It slipped', columns: ['c2'] }

test('results have four digits, and very large or small ones a power of ten', () => {
  for (const [value, text] of [[97, '97.00'], [98.363636, '98.36'], [0, '0'], [12345.6, '12346'], [-0.0001234, '-0.0001234'], [0.00001234, '1.234 × 10⁻⁵'], [9999.9, '10000'], [123456, '1.235 × 10⁵'], [null, '–']]) assert.equal(resultNumber(value), text)
  assert.equal(resultNumber(98.363636, 2), '98.36')
  assert.equal(resultNumber(-0.001, 2), '0.00')
  assert.equal(resultX(1_767_225_600_000_000, 'date'), '2026-01-01')
})

test('an axis has round numbers around the data, also if all values are the same', () => {
  assert.deepEqual([0.7, 1, 1.2, 3, 7, 40].map(niceStep), [1, 1, 2, 5, 10, 50])
  const axis = numberAxis(0, 189, 5)
  assert.deepEqual([axis.low, axis.high, axis.ticks.map((tick) => tick.text)], [0, 200, ['0', '50', '100', '150', '200']])
  assert.deepEqual(numberAxis(0.1, 0.32, 4).ticks.map((tick) => tick.text), ['0.1', '0.2', '0.3', '0.4'])
  for (const value of [5, 0, -3]) {
    const flat = numberAxis(value, value, 5)
    assert.ok(flat.low < flat.high && flat.ticks.length > 1 && flat.ticks.length < 12)
  }
  assert.equal(roundToAxis(19.87, numberAxis(0, 100, 8), 'number'), 20)
})

test('dates have ticks at whole days, months or years', () => {
  const at = (text) => Date.parse(text) * 1000
  const texts = (from, to) => dateAxis(at(from), at(to), 8).ticks.map((tick) => tick.text)
  assert.deepEqual(texts('2026-01-01', '2026-01-08').slice(0, 2), ['2026-01-01', '2026-01-02'])
  assert.deepEqual(texts('2025-11-15', '2026-05-20'), ['2025-12-01', '2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01', '2026-05-01'])
  assert.deepEqual(texts('1950-01-01', '2026-01-01').slice(0, 2), ['1950-01-01', '1960-01-01'])
  assert.ok(texts('0100-01-01', '2026-01-01').length < 12)
  assert.ok(dateAxis(at('2026-01-01'), at('2026-01-01'), 8).low < at('2026-01-01'))
})

test('a reading keeps milliseconds, a text field shows whole seconds, and an impossible date is refused', () => {
  const time = Date.parse('2026-01-31T14:30:05.120Z') * 1000
  assert.equal(dateText(time), '2026-01-31 14:30:05.120')
  assert.equal(dateFieldText(time), '2026-01-31 14:30:05')
  assert.equal(readDate(dateFieldText(time)), Date.parse('2026-01-31T14:30:05Z') * 1000)
  assert.equal(readDate('2026-02-31'), 'wrong')
  assert.deepEqual([NaN, Infinity, 1e30].map(dateText), ['', '', ''])
})

test('a new report uses the chosen columns, then the Y columns, then any numbers', () => {
  const column = (id, kind, role) => ({ id, kind, role })
  const sheet = { id: table.id, columns: [column('c1', 'number', 'X'), column('c2', 'number', 'Y'), column('c3', 'text', 'Y'), column('c4', 'number', 'Y')] }
  assert.deepEqual(firstAnalysis('line', sheet).ys, ['c2', 'c4'])
  assert.deepEqual(firstAnalysis('line', sheet, ['c4', 'c3']).ys, ['c4'])
  assert.deepEqual(firstAnalysis('line', { ...sheet, columns: [column('c1', 'number', 'X')] }).ys, ['c1'])
  assert.equal(firstAnalysis('line', { ...sheet, columns: [column('c3', 'text', 'Y')] }), null)
  assert.equal(firstAnalysis('line', { ...sheet, columns: Array.from({ length: 30 }, (_, i) => column(`c${i + 1}`, 'number', 'Y')) }).ys.length, 8)
})

test('an analysis of a graph uses its visible curves, and a part of one curve only that part', () => {
  const settings = makeSettings({ ys: ['c2', 'c3'], x: 'c1', styles: { c2: makeStyle({ show: false }) } })
  assert.deepEqual(curveAnalysis('line', settings).ys, ['c3'])
  const part = curveAnalysis('area', settings, makeCurve({ column: 'c2' }), { low: 5, high: 20 })
  assert.deepEqual([part.ys, part.x, part.range, part.start, part.end], [['c2'], 'c1', 'x', 5, 20])
  assert.deepEqual(curveAnalysis('line', makeSettings({ ys: ['c2', 'c3'], group: 'c5' })).ys, ['c2'])
})

test('the sentence names the data, the result, the range and the excluded points', () => {
  const settings = newAnalysis('line', { table: table.id, ys: ['c2'], range: 'x', start: 5, end: 20 })
  const line = { kind: 'line', datasets: [dataset({ numbers: lineNumbers }), dataset({ key: 'c4', letter: 'D', problem: 'Too few' })] }
  assert.equal(sentence(line, 0, settings, table), 'Gels, Gel A (column B): y = 1.616·x − 16.18 (slope 1.616 ± 0.09400 kPa/% SE, R² = 0.9703, n = 11). Range used: Strain from 5 to 20 %.')
  assert.equal(sentence(line, 1, settings, table), '')
  const all = newAnalysis('statistics', { table: table.id, ys: ['c2'] })
  assert.equal(sentence({ kind: 'statistics', datasets: [dataset({ numbers: statistics, excluded: [gone] })] }, 0, all, table), 'Gels, Gel A: 12.00 ± 2.000 kPa (mean ± SD, n = 3). One point was excluded: It slipped.')
  assert.equal(rangeText({ ...all, range: 'rows', start: 1, end: 2000 }), 'Rows 1 to 2,000')
})

test('tables show dashes without a result, and units in the heading only if they are the same', () => {
  const line = { kind: 'line', datasets: [dataset({ numbers: lineNumbers }), dataset({ key: 'c4' })] }
  const { numbers, quality } = reportTables(line, -1)
  assert.equal(numbers.heads[1].text, 'Slope (kPa/%)')
  assert.deepEqual(numbers.rows[1], ['–', '–', '–', '–', '–', '–'])
  assert.deepEqual(quality.rows[0], ['11', '9.890', '0.97031', '0.96695', '0'])
  const mixed = { kind: 'line', datasets: [line.datasets[0], dataset({ units: { x: '%', y: 'MPa', slope: 'MPa/%', area: 'MPa·%' } })] }
  assert.equal(sameUnits(mixed), false)
  assert.equal(reportTables(mixed, -1).numbers.heads[1].text, 'Slope')
  assert.equal(reportCharts(mixed, 0, true, '').picture.xTitle, 'Strain (%)')
  assert.deepEqual(mainNumbers(line, 1), [['Slope (kPa/%)', '–'], ['R²', '–'], ['Points', '–']])
})

test('a report draws at most twelve datasets, and always the chosen one', () => {
  assert.deepEqual(shownPlaces(3, 1), [0, 1, 2])
  assert.equal(shownPlaces(40, 30).length, 12)
  assert.equal(shownPlaces(40, 30).at(-1), 30)
  const many = { kind: 'highest', datasets: Array.from({ length: 40 }, (_, i) => dataset({ key: `=${i}` })) }
  assert.equal(new Set(reportCharts(many, 30, true, '').picture.marks.map((mark) => mark.place)).size, 12)
})

test('points outside the range are drawn only for all data, and a curve stays in the order of its rows', () => {
  const highest = { kind: 'highest', datasets: [dataset({ points: { x: [10, 20], y: [1, 2], row: [2, 3] }, outside: { x: [0, 30], y: [0, 3], row: [1, 4] }, excluded: [gone], numbers: { count: 2, y: 2, x: 20 } })] }
  const all = reportCharts(highest, 0, true, '').picture
  assert.deepEqual(all.lines[0].points.map(([x]) => x), [0, 10, 20, 30])
  assert.equal(all.marks.filter((mark) => mark.state === 'outside').length, 2)
  const part = reportCharts(highest, 0, false, '').picture
  assert.deepEqual(part.marks.map((mark) => mark.state), ['used', 'used', 'excluded'])
  assert.deepEqual(part.diamonds, [{ place: 0, x: 20, y: 2 }])
})

test('a graph finds an excluded point and says why it is excluded', () => {
  const drawing = makeDrawing({ curves: [makeCurve({ excluded: [{ ...gone, x: 50, y: 20 }] })] })
  const settings = makeSettings()
  const layout = layoutFigure(settings, drawing)
  const hit = { curve: 0, point: 0, excluded: true }
  assert.deepEqual(nearestPoint(settings, drawing, layout, pointPlace(settings, drawing, layout, hit), 2), hit)
  const text = describePoint(settings, drawing, table, hit)
  assert.deepEqual(text.rows.find(([name]) => name === 'Excluded'), ['Excluded', 'It slipped'])
})

test('the caption gives the equation of a fitted line and mentions excluded points', () => {
  const drawing = makeDrawing({ curves: [makeCurve({ excluded: [gone] })], fits: [{ analysis: '000000000009', curve: 'c2', numbers: lineNumbers }] })
  const text = caption(makeSettings(), drawing)
  assert.ok(text.includes('The line is a linear fit: y = 1.616·x − 16.18, R² = 0.9703, n = 11.'), text)
  assert.ok(text.includes('Crossed open symbols were excluded'))
  assert.ok(!caption(makeSettings({ excluded: false }), drawing).includes('Crossed'))
})
