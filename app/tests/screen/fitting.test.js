import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reportCharts } from '../../src/analysis/charts.ts'
import { detailTables } from '../../src/analysis/details.ts'
import { sectionsOf } from '../../src/analysis/sections.ts'
import { withKnot, withoutPeak, withPeak } from '../../src/analysis/signalChanges.ts'
import { reportTables } from '../../src/analysis/tables.ts'
import { sentence } from '../../src/analysis/words.ts'
import { GRAPH_ANALYSIS_KINDS, newAnalysis } from '../../src/shared/analysisKinds.ts'
import { mainNumbers, valueWithError } from '../../src/shared/analysisText.ts'
import { curveWords } from '../../src/shared/curveWords.ts'
import { figureMarks } from '../../src/shared/figure/figureMarks.ts'
import { layoutFigure } from '../../src/shared/figure/figureLayout.ts'
import { caption } from '../../src/shared/graph/panel/caption.ts'
import { signalText } from '../../src/shared/signalWords.ts'
import { makeCurve, makeDrawing, makeSettings } from './makeGraph.js'
import { makeDataset, table } from './makeReport.js'

const parameter = (name, value, se, more) => ({ name, unit: '', value, se, ci95: se && se * 2, start: 1, automatic: 1, state: 'found', ...more })
const parameters = [parameter('A', 238.942, 2.70701, { unit: 'kPa' }), parameter('k', 0.000550156, 0.00000726687)]
const curveNumbers = { count: 14, residual_sd: 0.10188, r2: 0.999999, adjusted_r2: 0.999998, steps: 7, x_low: 0, x_high: 10 }
const line = { x: [0, 5, 10], y: [0, 20, 36] }
const curveMore = { parameters, curve: line, start: { x: [0, 10], y: [0, 9000] }, residuals: { x: [0, 10], y: [0.1, -0.1], row: [1, 2] }, warnings: [], equation_problem: '' }
const base = { table: table.id, ys: ['c2'] }
const rise = newAnalysis('curve', { ...base, curve: { function: 'rise', order: 3, equation: '', weights: 'counts', parameters: [] } })
const fitted = { kind: 'curve', datasets: [makeDataset({ numbers: curveNumbers, more: curveMore })] }

const peak = (at, more) => ({ row: at, at, top: at * 2, from_x: at - 1, to_x: at + 1, x: at, height: at, width: 2, area: 3, share: 50, errors: null, found: true, added: null, ...more })
const peaks = [peak(3), peak(7, { width: null, found: false, added: 7 })]
const signalMore = { smooth: line, baseline: { x: [0, 10], y: [-5, 4] }, new: { x: [0, 3, 10], y: [0, 30, 1] }, knots: [], warnings: [], apart: 0.1, peaks, fit: null, fit_problem: '' }
const peakNumbers = { count: 2, peaks: 2, highest_x: 7, highest: 7, area: 6, noise: 0.3, r2: null, residual_sd: null }
const found = { kind: 'peaks', datasets: [makeDataset({ numbers: peakNumbers, more: signalMore })] }
const peaksSettings = newAnalysis('peaks', base)

test('a value stops at the second digit of its error', () => {
  for (const [value, error, text] of [
    [238.942, 2.70701, '238.9 ± 2.7'], [0.000550156, 0.00000726687, '(5.502 ± 0.073) × 10⁻⁴'], [12345.6, 234, '12350 ± 230'], [1.5, 0.0996, '1.50 ± 0.10'], [-3.2e9, 1.2e8, '(-3.20 ± 0.12) × 10⁹'],
    [5, null, '5.000'], [5, 0, '5.000'], [null, null, '–'], [0.02, 3, '0.0 ± 3.0'],
  ]) assert.equal(valueWithError(value, error), text)
  assert.equal(valueWithError(238.942, 2.70701, 3), '238.942 ± 2.707')
})

test('the sentences of the new reports', () => {
  assert.equal(sentence(fitted, 0, rise, table), 'Gels, Gel A: exponential rise, y = A · (1 − exp(−k·x)), with A = 238.9 ± 2.7 kPa, k = (5.502 ± 0.073) × 10⁻⁴ (value ± SE, R² = 1.00000, n = 14). Weights: 1 / Y.')
  assert.equal(sentence(found, 0, peaksSettings, table), 'Gels, Gel A: 2 peaks. The highest is at 7.000 %. Smoothing: Savitzky–Golay, 11 points, order 2; baseline: automatic (arPLS, stiffness 6).')
  const smooth = { kind: 'smooth', datasets: [makeDataset({ numbers: { count: 2, raw_highest: 9, raw_lowest: 0, highest: 8, lowest: 0, noise: 0.2, lost: 11.11, baseline_low: null, baseline_high: null }, more: signalMore })] }
  assert.equal(sentence(smooth, 0, peaksSettings, table), 'Gels, Gel A: smoothing: Savitzky–Golay, 11 points, order 2; baseline: automatic (arPLS, stiffness 6). Smoothing made the highest value 11.1 % lower.')
  assert.equal(signalText({ ...peaksSettings.signal, smoothing: 'none', baseline: 'points', knots: [{ curve: 'c2', x: 1, y: 1 }, { curve: 'c4', x: 1, y: 1 }] }, 'c2'), 'baseline: 1 chosen point')
  assert.deepEqual(mainNumbers(fitted, 0).map(([name, value]) => `${name}: ${value}`), ['A (kPa): 238.9 ± 2.7', 'k: (5.502 ± 0.073) × 10⁻⁴', 'R²: 1.00000', 'Points: 14'])
})

test('equations and parameters have plain words', () => {
  assert.equal(curveWords({ function: 'polynomial', order: 3 }).equation, 'y = b0 + b1·x + b2·x² + b3·x³')
  assert.equal(curveWords({ function: 'polynomial', order: 2 }).parameters.b2, 'Factor of x²')
  assert.equal(curveWords({ function: 'own', equation: ' y = a*x' }).equation, 'y = a*x')
})

test('a far starting curve does not make the graph flat, and a failed fit always shows it', () => {
  const { picture } = reportCharts(fitted, 0, true, '', rise)
  assert.ok(picture.include.every(([, y]) => y <= 36 * 1.12) && picture.include.length === 3)
  assert.deepEqual(picture.strokes.map(({ id, always }) => [id, Boolean(always)]), [['start', false], ['curve', false]])
  const failed = { kind: 'curve', datasets: [makeDataset({ problem: 'No', more: { ...curveMore, curve: null, residuals: null } })] }
  assert.deepEqual(reportCharts(failed, 0, true, '', rise).picture.strokes.map(({ id, always }) => [id, always]), [['start', true]])
  const two = { kind: 'curve', datasets: [...fitted.datasets, makeDataset({ key: 'c4' })] }
  assert.deepEqual(reportTables(two, -1).all.rows, [['238.9 ± 2.7', '(5.502 ± 0.073) × 10⁻⁴', '1.00000', '14'], ['–', '–', '–', '–']])
  assert.deepEqual(sectionsOf(rise, two, 0, 'look').map((section) => section.id), ['all', 'parameters', 'quality', 'picture', 'residuals'])
})

test('peaks have flags, areas and a row each, and fitted peaks have residuals too', () => {
  const charts = reportCharts(found, 0, true, '', peaksSettings)
  assert.deepEqual(charts.picture.flags.map(({ x, y, number }) => [x, y, number]), [[3, 6, 1], [7, 14, 2]])
  assert.deepEqual([charts.flat.fills.length, charts.flat.yTitle, charts.residuals], [2, 'Height above the baseline (kPa)', undefined])
  assert.deepEqual(detailTables(found, 0, peaksSettings).peaks.rows.map(({ name, cells }) => [name, ...cells]), [['Peak 1', '3.000', '3.000', '2.000', '3.000', '50.0'], ['Peak 2 (added by you)', '7.000', '7.000', 'Overlaps', '3.000', '50.0']])
  const fit = { measured: line, sum: line, each: [line, line], residuals: curveMore.residuals, steps: 3 }
  const together = { kind: 'peaks', datasets: [makeDataset({ numbers: { ...peakNumbers, r2: 0.99 }, more: { ...signalMore, fit } })] }
  assert.ok(reportCharts(together, 0, true, '', peaksSettings).residuals.aroundZero)
  assert.deepEqual(sectionsOf(peaksSettings, together, 0, 'look').map((section) => section.title), ['Curve and peaks', 'Fitted peaks', 'Fitted peaks and their sum', 'Residuals'])
  const nothing = { kind: 'peaks', datasets: [makeDataset({ problem: 'Too few points' })] }
  assert.deepEqual(Object.keys(reportCharts(nothing, 0, true, '', peaksSettings)), ['picture'])
})

test('peaks and points of the baseline are added and removed by hand', () => {
  const dataset = makeDataset({ points: { x: [0, 1, 2, 3], y: [0, 1, 2, 3], row: [1, 2, 3, 4] } })
  const signal = { ...peaksSettings.signal, removed: [{ curve: 'c2', x: 1 }, { curve: 'c4', x: 1 }] }
  assert.equal(withPeak(signal, dataset, [peak(3)], 2.8), null)
  assert.deepEqual(withPeak(signal, dataset, [], 1.2), { at: 1, changes: { removed: [{ curve: 'c4', x: 1 }] } }, 'a removed peak comes back')
  assert.deepEqual(withPeak(signal, dataset, [], 2.2).changes, { added: [{ curve: 'c2', x: 2 }] })
  assert.deepEqual(withoutPeak({ added: [{ curve: 'c2', x: 2.1 }], removed: [] }, 'c2', peak(2, { added: 2.1 })), { added: [], removed: [{ curve: 'c2', x: 2 }] })
  assert.deepEqual(withoutPeak({ added: [{ curve: 'c2', x: 2.1 }], removed: [] }, 'c2', peak(2, { added: 2.1, found: false })), { added: [] })
  const knots = [{ curve: 'c2', x: 1, y: 5 }, { curve: 'c4', x: 2, y: 5 }]
  assert.deepEqual(withKnot({ knots }, 'c2', 1.05, 9, 0.1).knots, [knots[1]])
  assert.deepEqual(withKnot({ knots }, 'c2', 2, 9, 0.1).knots.map(({ curve, y }) => [curve, y]), [['c2', 5], ['c4', 5], ['c2', 9]])
})

test('a graph offers fits and peaks, but new reports of peaks begin with a clean curve', () => {
  assert.deepEqual(GRAPH_ANALYSIS_KINDS.map((item) => item.kind), ['statistics', 'line', 'curve', 'peaks', 'area', 'highest'])
  assert.deepEqual([peaksSettings.signal.smoothing, peaksSettings.signal.baseline, rise.signal.smoothing], ['polynomial', 'auto', 'none'])
})

test('a graph names its peaks without covering a name, and the caption explains what was added', () => {
  const label = (x, y, value) => ({ x, y, value, below: false })
  const fits = [
    { kind: 'peaks', curve: 'c2', x: [], y: [], numbers: peakNumbers, settings: peaksSettings, labels: [label(40, 20, 40), label(40.5, 19, 40.5), label(90, 10, 90), label(5000, 1, 1)] },
    { kind: 'curve', curve: 'c2', ...line, numbers: curveNumbers, settings: rise, parameters, labels: [] },
    { kind: 'smooth', curve: 'c2', ...line, numbers: { count: 3 }, settings: peaksSettings, labels: [] },
  ]
  const drawing = makeDrawing({ curves: [makeCurve()], fits })
  const settings = makeSettings()
  const names = figureMarks(settings, drawing, layoutFigure(settings, drawing)).texts.filter((text) => ['40.00', '40.50', '90.00', '1.000'].includes(text.text))
  assert.deepEqual(names.map((name) => name.text).toSorted(), ['40.00', '40.50', '90.00'])
  const [first, second] = ['40.00', '40.50'].map((text) => names.find((name) => name.text === text))
  assert.ok(Math.abs(first.y - second.y) >= first.size * 0.99)
  const text = caption(settings, drawing)
  assert.ok(text.includes('The numbers beside the curve are the positions of its peaks (smoothing: Savitzky–Golay, 11 points, order 2; baseline: automatic (arPLS, stiffness 6)).'), text)
  assert.ok(text.includes('The fitted curve is an exponential rise: y = A · (1 − exp(−k·x)), with A = 238.9 ± 2.7 kPa, k = (5.502 ± 0.073) × 10⁻⁴ (value ± SE, R² = 1.0000, n = 14).'), text)
  assert.ok(text.includes('The new curve was made from the measured one (smoothing'), text)
})
