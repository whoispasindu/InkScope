import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitText } from '../../src/shared/figure/fitText.ts'
import { layoutFigure } from '../../src/shared/figure/figureLayout.ts'
import { nearestPoint, partAt, pointPlace } from '../../src/shared/figure/hitTest.ts'
import { textWidth } from '../../src/shared/figure/measure.ts'
import { paintCurves } from '../../src/shared/figure/paintCurves.ts'
import { plainText, richText } from '../../src/shared/figure/richText.ts'
import { symbolPath } from '../../src/shared/figure/symbols.ts'
import { traceArea, traceCurve } from '../../src/shared/figure/traceCurve.ts'
import { PT, round2 } from '../../src/shared/figure/units.ts'

/** Writes down what is drawn, as an SVG path. */
function writingPen() {
  const write = (letter) => (...numbers) => void (pen.path += letter + numbers.map(round2).join(' '))
  const pen = { path: '', moveTo: write('M'), lineTo: write('L'), bezierCurveTo: write('C') }
  return pen
}

function curvePath(points, connect) {
  const pen = writingPen()
  traceCurve(pen, points.map(([x]) => x), points.map(([, y]) => y), connect)
  return pen.path
}

function makeStyle(overrides = {}) {
  return {
    color: '#087aff',
    shape: 'circle',
    size: 4,
    width: 1.5,
    dash: 'solid',
    hollow: false,
    show: true,
    name: '',
    ...overrides,
  }
}

function makeAxis(overrides = {}) {
  return {
    title: 'Axis',
    auto_title: 'Axis',
    kind: 'number',
    low: 0,
    high: 100,
    log: false,
    auto: { low: 0, high: 100, step: 20 },
    ticks: [
      { at: 0, text: '0' },
      { at: 20, text: '20' },
      { at: 40, text: '40' },
      { at: 60, text: '60' },
      { at: 80, text: '80' },
      { at: 100, text: '100' },
    ],
    small_ticks: [10, 30, 50, 70, 90],
    not_shown: 0,
    ...overrides,
  }
}

function makeCurve(overrides = {}) {
  return {
    key: 'c2',
    name: 'Curve 1',
    column: 'c2',
    x_column: 'c1',
    right: false,
    style: makeStyle(),
    points: 3,
    ordered: true,
    lifted: 0,
    x: [0, 50, 100],
    y: [10, 60, 90],
    row_id: [1, 2, 3],
    error: null,
    n: null,
    ...overrides,
  }
}

function makeSettings(overrides = {}) {
  return {
    kind: 'both',
    table: '000000000001',
    x: 'c1',
    ys: ['c2'],
    right: [],
    group: '',
    same_x: 'each',
    offset: 60,
    bins: 0,
    bands: [],
    errors: { show: 'none', band: false, cap: 1.5, width: 0.75 },
    x_axis: { title: null, low: null, high: null, step: null, log: false },
    y_axis: { title: null, low: null, high: null, step: null, log: false },
    right_axis: { title: null, low: null, high: null, step: null, log: false },
    connect: 'straight',
    grid: false,
    legend: true,
    legend_at: null,
    frame: true,
    small_ticks: true,
    ticks: 'inside',
    page: { width: 120, height: 84, font: 'Arial', size: 9 },
    notes: [],
    styles: {},
    ...overrides,
  }
}

function makeDrawing(overrides = {}) {
  return {
    curves: [makeCurve()],
    bars: null,
    x_axis: makeAxis({ title: 'Strain (%)' }),
    y_axis: makeAxis({ title: 'Stress (MPa)' }),
    right_axis: null,
    left_out: 0,
    mixed_units: [],
    errors_from: 'nothing',
    ...overrides,
  }
}

test('symbols and straight or step curve paths match the design shapes', () => {
  assert.equal(symbolPath('circle', 10, 20, 2), 'M8 20a2 2 0 1 0 4 0a2 2 0 1 0 -4 0z')
  assert.equal(symbolPath('square', 10, 20, 1), 'M9.11 19.11L10.89 19.11L10.89 20.89L9.11 20.89z')
  assert.equal(symbolPath('triangle', 0, 0, 1), 'M0 -1.2L1.1 0.8L-1.1 0.8z')
  assert.equal(symbolPath('down', 0, 0, 1), 'M0 1.2L1.1 -0.8L-1.1 -0.8z')
  assert.equal(symbolPath('diamond', 0, 0, 1), 'M0 -1.3L1.15 0L0 1.3L-1.15 0z')

  assert.equal(curvePath([], 'straight'), '')
  assert.equal(curvePath([[1.234, 5.678]], 'straight'), 'M1.23 5.68')
  assert.equal(
    curvePath(
      [
        [0, 0],
        [10, 5],
        [20, 10],
      ],
      'straight',
    ),
    'M0 0L10 5L20 10',
  )
  assert.equal(
    curvePath(
      [
        [0, 0],
        [10, 5],
        [20, 10],
      ],
      'step',
    ),
    'M0 0L10 0L10 5L20 5L20 10',
  )
})

test('an area between two step lines follows both lines', () => {
  const pen = writingPen()
  traceArea(pen, { xs: [0, 10], ys: [5, 8] }, { xs: [0, 10], ys: [1, 2] }, 'step')
  assert.equal(pen.path, 'M0 5L10 5L10 8L10 2L10 1L0 1L0 5')
})

test('smooth curve passes every point and never overshoots its neighbours', () => {
  const datasets = [
    [
      [0, 0],
      [10, 0],
      [20, 10],
      [30, 10],
      [40, 2],
      [50, 2],
      [60, 15],
    ],
    [
      [0, 0],
      [1, 1],
      [100, 2],
      [101, 50],
      [102, 50],
    ],
    [
      [0, 0],
      [5, 0],
      [5, 10],
      [10, 10],
    ],
  ]

  for (const points of datasets) {
    const path = curvePath(points, 'smooth')
    assert.ok(!path.includes('NaN'), 'smooth path should never contain NaN')
    const startMatch = path.match(/^M(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/)
    assert.ok(startMatch)
    let x0 = Number(startMatch[1])
    let y0 = Number(startMatch[2])
    assert.equal(x0, points[0][0])
    assert.equal(y0, points[0][1])

    const segments = [...path.matchAll(/C(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)]
    assert.equal(segments.length, points.length - 1)

    for (let i = 0; i < segments.length; i++) {
      const cy1 = Number(segments[i][2])
      const cy2 = Number(segments[i][4])
      const x1 = Number(segments[i][5])
      const y1 = Number(segments[i][6])
      assert.equal(x1, points[i + 1][0])
      assert.equal(y1, points[i + 1][1])

      const low = Math.min(y0, y1) - 0.02
      const high = Math.max(y0, y1) + 0.02
      for (let step = 0; step <= 40; step++) {
        const t = step / 40
        const u = 1 - t
        const y = u * u * u * y0 + 3 * u * u * t * cy1 + 3 * u * t * t * cy2 + t * t * t * y1
        assert.ok(y >= low && y <= high, `y=${y} overshot [${low}, ${high}] on segment ${i}`)
      }
      x0 = x1
      y0 = y1
    }
  }
})

test('rich text handles superscripts, subscripts, Greek letters, lone markers and plainText', () => {
  assert.deepEqual(richText(''), [])
  assert.deepEqual(richText('Stress (\\sigma)'), [{ text: 'Stress (σ)', shift: 0 }])
  assert.deepEqual(richText('Area (mm^2)'), [
    { text: 'Area (mm', shift: 0 },
    { text: '2', shift: 1 },
    { text: ')', shift: 0 },
  ])
  assert.deepEqual(richText('10^{-3} m^2 s^{-1}'), [
    { text: '10', shift: 0 },
    { text: '-3', shift: 1 },
    { text: ' m', shift: 0 },
    { text: '2', shift: 1 },
    { text: ' s', shift: 0 },
    { text: '-1', shift: 1 },
  ])
  assert.deepEqual(richText('H_{2}O and CO_2'), [
    { text: 'H', shift: 0 },
    { text: '2', shift: -1 },
    { text: 'O and CO', shift: 0 },
    { text: '2', shift: -1 },
  ])
  assert.deepEqual(richText('x^\\alpha + T_\\mu'), [
    { text: 'x', shift: 0 },
    { text: 'α', shift: 1 },
    { text: ' + T', shift: 0 },
    { text: 'μ', shift: -1 },
  ])
  assert.deepEqual(richText('a ^ b'), [{ text: 'a ^ b', shift: 0 }])
  assert.deepEqual(richText('a_ '), [{ text: 'a_ ', shift: 0 }])
  assert.deepEqual(richText('^'), [{ text: '^', shift: 0 }])
  assert.deepEqual(richText('_'), [{ text: '_', shift: 0 }])
  assert.deepEqual(richText('\\unknown \\toString'), [{ text: '\\unknown \\toString', shift: 0 }])

  assert.equal(plainText('\\Delta\\sigma (10^{-3} N/m^2)'), 'Δσ (10-3 N/m2)')
  assert.equal(
    plainText('\\alpha\\beta\\gamma\\delta\\epsilon\\zeta\\eta\\theta\\iota\\kappa\\lambda\\mu\\nu\\xi\\omicron\\pi\\rho\\sigma\\tau\\upsilon\\phi\\chi\\psi\\omega'),
    'αβγδεζηθικλμνξοπρστυφχψω',
  )
  assert.equal(
    plainText('\\Alpha\\Beta\\Gamma\\Delta\\Epsilon\\Zeta\\Eta\\Theta\\Iota\\Kappa\\Lambda\\Mu\\Nu\\Xi\\Omicron\\Pi\\Rho\\Sigma\\Tau\\Upsilon\\Phi\\Chi\\Psi\\Omega'),
    'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ',
  )
})

test('textWidth falls back cleanly in Node without document', () => {
  assert.equal(textWidth('', 3, 'Arial'), 0)
  assert.ok(Math.abs(textWidth('1234', 3, 'Arial') - 4 * 3 * 0.56) < 1e-9)
})

test('layout keeps everything on the page from 40x30 mm to 300x250 mm and 4 to 36 pt', () => {
  const pages = [
    [40, 30],
    [85, 65],
    [120, 84],
    [180, 110],
    [300, 250],
  ]
  const fontSizes = [4, 6, 9, 14, 24, 36]
  const tickModes = ['inside', 'outside']

  for (const [width, height] of pages) {
    for (const size of fontSizes) {
      for (const ticks of tickModes) {
        for (const withRight of [false, true]) {
          const settings = makeSettings({
            ticks,
            page: { width, height, font: 'Arial', size },
          })
          const drawing = makeDrawing({
            right_axis: withRight ? makeAxis({ title: 'Temperature (K)', low: 200, high: 400 }) : null,
          })
          const layout = layoutFigure(settings, drawing)
          const { plot, legend } = layout

          assert.ok(plot.left >= 0 && plot.top >= 0, `plot origin negative on ${width}x${height} @ ${size}pt`)
          assert.ok(plot.width > 0 && plot.height > 0, `plot non-positive on ${width}x${height} @ ${size}pt`)
          assert.ok(plot.left + plot.width <= width + 1e-9, `plot exceeds width on ${width}x${height} @ ${size}pt`)
          assert.ok(plot.top + plot.height <= height + 1e-9, `plot exceeds height on ${width}x${height} @ ${size}pt`)

          assert.ok(layout.xTickY >= 0 && layout.xTickY <= height)
          assert.ok(layout.xTitlePos.x >= 0 && layout.xTitlePos.x <= width)
          assert.ok(layout.xTitlePos.y >= 0 && layout.xTitlePos.y <= height)
          assert.ok(layout.yTickX >= 0 && layout.yTickX <= width)
          assert.ok(layout.yTitlePos.x >= 0 && layout.yTitlePos.x <= width)
          assert.ok(layout.yTitlePos.y >= 0 && layout.yTitlePos.y <= height)

          if (withRight) {
            assert.ok(layout.rightTitlePos !== null)
            assert.ok(layout.rightTickX >= 0 && layout.rightTickX <= width)
            assert.ok(layout.rightTitlePos.x >= 0 && layout.rightTitlePos.x <= width)
            assert.ok(layout.rightTitlePos.y >= 0 && layout.rightTitlePos.y <= height)
          } else {
            assert.equal(layout.rightTitlePos, null)
          }

          assert.ok(legend !== null)
          assert.ok(legend.x >= 0 && legend.y >= 0)
          assert.ok(legend.x + legend.width <= width + 1e-9)
          assert.ok(legend.y + legend.height <= height + 1e-9)
          assert.equal(layout.warnings.tooSmall, plot.width < 25 || plot.height < 20)
        }
      }
    }
  }
})

test('axis transforms invert accurately on linear, log, date and right axes', () => {
  const linearLayout = layoutFigure(
    makeSettings(),
    makeDrawing({
      x_axis: makeAxis({ low: -50, high: 250 }),
      y_axis: makeAxis({ low: -10, high: 40 }),
      right_axis: makeAxis({ low: 1, high: 1000, log: true }),
    }),
  )
  for (const v of [-50, 0, 37.5, 100, 250]) {
    assert.ok(Math.abs(linearLayout.valueAtX(linearLayout.x(v)) - v) < 1e-9)
  }
  for (const v of [-10, 0, 15.25, 40]) {
    assert.ok(Math.abs(linearLayout.valueAtY(linearLayout.y(v, false), false) - v) < 1e-9)
  }
  for (const v of [1, 2.5, 10, 316.22, 1000]) {
    assert.ok(Math.abs(linearLayout.valueAtY(linearLayout.y(v, true), true) - v) / v < 1e-9)
  }

  const logLayout = layoutFigure(
    makeSettings(),
    makeDrawing({
      x_axis: makeAxis({
        low: 0.01,
        high: 10000,
        log: true,
        ticks: [
          { at: 0.01, text: '0.01' },
          { at: 0.1, text: '0.1' },
          { at: 1, text: '1' },
          { at: 10, text: '10' },
          { at: 100, text: '100' },
          { at: 1000, text: '1000' },
          { at: 10000, text: '10000' },
        ],
      }),
    }),
  )
  for (const v of [0.01, 0.1, 1, 3.14159, 100, 10000]) {
    assert.ok(Math.abs(logLayout.valueAtX(logLayout.x(v)) - v) / v < 1e-9)
  }

  const startDate = Date.UTC(2026, 0, 1) * 1000
  const endDate = Date.UTC(2026, 11, 31) * 1000
  const dateLayout = layoutFigure(
    makeSettings(),
    makeDrawing({
      x_axis: makeAxis({
        kind: 'date',
        low: startDate,
        high: endDate,
        ticks: [
          { at: startDate, text: '2026-01-01' },
          { at: endDate, text: '2026-12-31' },
        ],
      }),
    }),
  )
  for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
    const v = startDate + (endDate - startDate) * frac
    assert.ok(Math.abs(dateLayout.valueAtX(dateLayout.x(v)) - v) < 1)
  }
})

test('tick texts never overlap, while column names stay and set crowded when tight', () => {
  const denseX = Array.from({ length: 30 }, (_, i) => ({ at: i * 10, text: String(i * 1000) }))
  const denseY = Array.from({ length: 25 }, (_, i) => ({ at: i * 4, text: String(i * 4) }))
  const layout = layoutFigure(
    makeSettings({ page: { width: 85, height: 50, font: 'Arial', size: 9 } }),
    makeDrawing({
      x_axis: makeAxis({ low: 0, high: 290, ticks: denseX }),
      y_axis: makeAxis({ low: 0, high: 96, ticks: denseY }),
    }),
  )

  assert.ok(layout.xTicks.length < denseX.length)
  for (let i = 1; i < layout.xTicks.length; i++) {
    const prev = layout.xTicks[i - 1]
    const curr = layout.xTicks[i]
    const prevRight = prev.pos + textWidth(prev.text, layout.fontSize, 'Arial') / 2
    const currLeft = curr.pos - textWidth(curr.text, layout.fontSize, 'Arial') / 2
    assert.ok(prevRight < currLeft, `X ticks "${prev.text}" and "${curr.text}" overlapped`)
  }

  assert.ok(layout.yTicks.length < denseY.length)
  for (let i = 1; i < layout.yTicks.length; i++) {
    const gap = Math.abs(layout.yTicks[i - 1].pos - layout.yTicks[i].pos)
    assert.ok(gap >= layout.fontSize, `Y ticks overlapped with gap ${gap}`)
  }

  const names = ['Material Alpha', 'Material Beta', 'Material Gamma', 'Material Delta', 'Material Epsilon']
  const columnDrawing = makeDrawing({
    x_axis: makeAxis({
      kind: 'names',
      low: -0.5,
      high: 4.5,
      ticks: names.map((text, index) => ({ at: index, text })),
    }),
    curves: names.map((name, index) => makeCurve({ key: `=${name}`, name, x: [index], y: [20 + index * 10] })),
  })

  const tightColumns = layoutFigure(
    makeSettings({ kind: 'column', page: { width: 65, height: 60, font: 'Arial', size: 9 } }),
    columnDrawing,
  )
  assert.equal(tightColumns.xTicks.length, names.length)
  assert.equal(tightColumns.warnings.crowded, true)
  assert.equal(tightColumns.legend, null)

  const roomyColumns = layoutFigure(
    makeSettings({ kind: 'column', page: { width: 220, height: 80, font: 'Arial', size: 8 } }),
    makeDrawing({
      x_axis: makeAxis({
        kind: 'names',
        low: -0.5,
        high: 4.5,
        ticks: ['A', 'B', 'C', 'D', 'E'].map((text, index) => ({ at: index, text })),
      }),
      curves: ['A', 'B', 'C', 'D', 'E'].map((name, index) => makeCurve({ key: `=${name}`, name, x: [index], y: [20 + index * 10] })),
    }),
  )
  assert.equal(roomyColumns.xTicks.length, 5)
  assert.equal(roomyColumns.warnings.crowded, false)
})

test('legend picks the emptiest corner, respects legend_at and counts covered points', () => {
  // Put points in top-right, top-left and bottom-right, leaving only bottom-left empty.
  const xs = [10, 12, 15, 85, 88, 90, 85, 88, 90]
  const ys = [85, 88, 90, 85, 88, 90, 10, 12, 15]
  const drawing = makeDrawing({
    curves: [makeCurve({ key: 'c2', name: 'Sample A', x: xs, y: ys })],
  })
  const autoLayout = layoutFigure(makeSettings(), drawing)
  assert.ok(autoLayout.legend !== null)
  assert.ok(autoLayout.legend.x < autoLayout.plot.left + autoLayout.plot.width / 2)
  assert.ok(autoLayout.legend.y > autoLayout.plot.top + autoLayout.plot.height / 2)
  assert.equal(autoLayout.warnings.legendCovers, 0)

  // Moving the legend onto the top-right cluster should report covered points.
  const manualLayout = layoutFigure(makeSettings({ legend_at: [1, 0] }), drawing)
  assert.ok(manualLayout.legend !== null)
  assert.ok(manualLayout.legend.x > manualLayout.plot.left + manualLayout.plot.width / 2)
  assert.ok(manualLayout.legend.y < manualLayout.plot.top + manualLayout.plot.height / 2)
  assert.ok(manualLayout.warnings.legendCovers >= 1)

  // Style overrides take precedence for name, style and visibility.
  const customLayout = layoutFigure(
    makeSettings({
      styles: {
        c2: makeStyle({ name: 'Renamed', show: true }),
        c3: makeStyle({ name: 'Hidden', show: false }),
      },
    }),
    makeDrawing({
      curves: [makeCurve({ key: 'c2', name: 'Original' }), makeCurve({ key: 'c3', name: 'Second' })],
    }),
  )
  assert.equal(customLayout.shown.length, 1)
  assert.equal(customLayout.nameOf(customLayout.shown[0]), 'Renamed')
  assert.equal(customLayout.fontSize, Math.round(9 * PT * 100) / 100)
})

test('hit tests work for scatter, preferred curve, column and histogram, and stay fast at 80,000 points', () => {
  const settings = makeSettings({ kind: 'scatter' })
  const drawing = makeDrawing({
    curves: [
      makeCurve({ key: 'c2', x: [20, 50, 80], y: [20, 50, 80] }),
      makeCurve({ key: 'c3', x: [20.5, 50.1, 80], y: [20, 50, 80] }),
    ],
  })
  const layout = layoutFigure(settings, drawing)
  const target = { x: layout.x(50), y: layout.y(50) }
  assert.deepEqual(nearestPoint(settings, drawing, layout, target, 2.4), { curve: 0, point: 1 })
  // Slightly closer to curve 0, but curve 1 is preferred and within the 0.15 mm preference bonus.
  assert.deepEqual(nearestPoint(settings, drawing, layout, target, 2.4, 'c3'), { curve: 1, point: 1 })
  assert.equal(nearestPoint(settings, drawing, layout, { x: layout.x(5), y: layout.y(95) }, 2.4), null)
  assert.deepEqual(pointPlace(settings, drawing, layout, { curve: 0, point: 1 }), target)

  // Column hit tests.
  const colSettings = makeSettings({ kind: 'column' })
  const colDrawing = makeDrawing({
    x_axis: makeAxis({
      kind: 'names',
      low: -0.5,
      high: 2.5,
      ticks: [
        { at: 0, text: 'A' },
        { at: 1, text: 'B' },
        { at: 2, text: 'C' },
      ],
    }),
    curves: [
      makeCurve({ key: '=A', name: 'A', x: [0], y: [40] }),
      makeCurve({ key: '=B', name: 'B', x: [1], y: [70] }),
      makeCurve({ key: '=C', name: 'C', x: [2], y: [20] }),
    ],
  })
  const colLayout = layoutFigure(colSettings, colDrawing)
  assert.deepEqual(
    nearestPoint(colSettings, colDrawing, colLayout, { x: colLayout.x(1), y: colLayout.y(35) }, 2.4),
    { curve: 1, point: 0 },
  )
  assert.equal(
    nearestPoint(colSettings, colDrawing, colLayout, { x: colLayout.x(1), y: colLayout.y(90) }, 2.4),
    null,
  )
  assert.deepEqual(pointPlace(colSettings, colDrawing, colLayout, { curve: 1, point: 0 }), {
    x: colLayout.x(1),
    y: colLayout.y(70),
  })

  // Histogram hit tests.
  const histSettings = makeSettings({ kind: 'histogram' })
  const histDrawing = makeDrawing({
    curves: [makeCurve({ key: 'c2', x: [], y: [] })],
    bars: { start: 0, width: 10, counts: [4, 12, 25, 18, 6], auto_count: 5 },
    x_axis: makeAxis({ low: 0, high: 50 }),
    y_axis: makeAxis({ low: 0, high: 30 }),
  })
  const histLayout = layoutFigure(histSettings, histDrawing)
  assert.deepEqual(
    nearestPoint(histSettings, histDrawing, histLayout, { x: histLayout.x(25), y: histLayout.y(10) }, 2.4),
    { curve: 0, point: 2 },
  )
  assert.deepEqual(pointPlace(histSettings, histDrawing, histLayout, { curve: 0, point: 2 }), {
    x: histLayout.x(25),
    y: histLayout.y(25),
  })
  assert.equal(
    nearestPoint(histSettings, histDrawing, histLayout, { x: histLayout.plot.left - 2, y: histLayout.y(10) }, 2.4),
    null,
  )

  // Performance with 80,000 points across 4 curves.
  const bigCurves = Array.from({ length: 4 }, (_, c) => {
    const xs = new Array(20000)
    const ys = new Array(20000)
    for (let i = 0; i < 20000; i++) {
      xs[i] = (i / 19999) * 100
      ys[i] = ((i * 7 + c * 17) % 1000) / 10
    }
    return makeCurve({ key: `c${c + 2}`, name: `C${c}`, x: xs, y: ys, points: 20000 })
  })
  const bigDrawing = makeDrawing({ curves: bigCurves })
  const bigLayout = layoutFigure(settings, bigDrawing)
  const query = { x: bigLayout.x(bigCurves[2].x[12345]), y: bigLayout.y(bigCurves[2].y[12345]) }
  const started = performance.now()
  const hit = nearestPoint(settings, bigDrawing, bigLayout, query, 2.4)
  const elapsed = performance.now() - started
  assert.ok(hit !== null)
  assert.equal(hit.curve, 2)
  assert.equal(hit.point, 12345)
  assert.ok(elapsed < 50, `80,000-point hit test took ${elapsed.toFixed(1)} ms`)
})

test('partAt distinguishes notes, legend, plot, axes and page', () => {
  const settings = makeSettings({
    legend_at: [1, 0],
    notes: [{ x: 40, y: 30, text: 'Peak \\alpha' }],
  })
  const drawing = makeDrawing({
    right_axis: makeAxis({ title: 'Right' }),
  })
  const layout = layoutFigure(settings, drawing)
  assert.ok(layout.legend !== null)

  assert.deepEqual(partAt(settings, layout, { x: 42, y: 29 }), { note: 0 })
  assert.equal(partAt(settings, layout, { x: layout.legend.x + 2, y: layout.legend.y + 2 }), 'legend')
  assert.equal(
    partAt(settings, layout, { x: layout.plot.left + layout.plot.width / 2, y: layout.plot.top + layout.plot.height / 2 }),
    'plot',
  )
  assert.equal(partAt(settings, layout, { x: layout.plot.left / 2, y: layout.plot.top + layout.plot.height / 2 }), 'y_axis')
  assert.equal(
    partAt(settings, layout, { x: layout.plot.left + layout.plot.width + 2, y: layout.plot.top + layout.plot.height / 2 }),
    'right_axis',
  )
  assert.equal(
    partAt(settings, layout, { x: layout.plot.left + layout.plot.width / 2, y: layout.plot.top + layout.plot.height + 4 }),
    'x_axis',
  )
  assert.equal(partAt(settings, layout, { x: layout.plot.left + layout.plot.width / 2, y: 0.5 }), 'page')

  // Without a right axis, the right margin belongs to the page.
  const noRightLayout = layoutFigure(settings, makeDrawing({ right_axis: null }))
  assert.equal(
    partAt(settings, noRightLayout, {
      x: noRightLayout.plot.left + noRightLayout.plot.width + 2,
      y: noRightLayout.plot.top + noRightLayout.plot.height / 2,
    }),
    'page',
  )
})

test('paintCurves draws bands, error bars, lines, symbols, columns and histograms cleanly', () => {
  const calls = []
  const noop = (name) => () => {
    calls.push(name)
  }
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    save: noop('save'),
    restore: noop('restore'),
    beginPath: noop('beginPath'),
    closePath: noop('closePath'),
    rect: noop('rect'),
    clip: noop('clip'),
    moveTo: noop('moveTo'),
    lineTo: noop('lineTo'),
    bezierCurveTo: noop('bezierCurveTo'),
    arc: noop('arc'),
    fill: noop('fill'),
    stroke: noop('stroke'),
    setLineDash: noop('setLineDash'),
  }

  const xySettings = makeSettings({
    kind: 'both',
    connect: 'smooth',
    bands: [['c2', 'c3']],
    errors: { show: 'sd', band: false, cap: 1.5, width: 0.75 },
  })
  const xyDrawing = makeDrawing({
    curves: [
      makeCurve({ key: 'c2', error: [2, 3, 4], style: makeStyle({ shape: 'circle', hollow: true }) }),
      makeCurve({ key: 'c3', y: [5, 40, 70], error: [1, 2, 1], style: makeStyle({ color: '#f0523a', shape: 'diamond' }) }),
    ],
  })
  paintCurves(ctx, xySettings, xyDrawing, layoutFigure(xySettings, xyDrawing), 'c2')
  assert.ok(calls.includes('clip'))
  assert.ok(calls.includes('bezierCurveTo'))
  assert.ok(calls.includes('arc'))
  assert.ok(calls.includes('fill'))
  assert.ok(calls.includes('stroke'))

  calls.length = 0
  const bandSettings = makeSettings({
    kind: 'line',
    errors: { show: 'sd', band: true, cap: 0, width: 0.75 },
  })
  paintCurves(ctx, bandSettings, xyDrawing, layoutFigure(bandSettings, xyDrawing))
  assert.ok(calls.includes('fill'))

  calls.length = 0
  const colSettings = makeSettings({
    kind: 'column',
    errors: { show: 'sd', band: false, cap: 1.5, width: 0.75 },
  })
  const colDrawing = makeDrawing({
    x_axis: makeAxis({ kind: 'names', low: -0.5, high: 1.5, ticks: [{ at: 0, text: 'A' }, { at: 1, text: 'B' }] }),
    curves: [
      makeCurve({ key: '=A', name: 'A', x: [0], y: [30], error: [4] }),
      makeCurve({ key: '=B', name: 'B', x: [1], y: [50], error: [6] }),
    ],
  })
  paintCurves(ctx, colSettings, colDrawing, layoutFigure(colSettings, colDrawing), '=A')
  assert.ok(calls.includes('rect'))
  assert.ok(calls.includes('fill'))
  assert.ok(calls.includes('stroke'))

  calls.length = 0
  const histSettings = makeSettings({ kind: 'histogram' })
  const histDrawing = makeDrawing({
    curves: [makeCurve({ key: 'c2', x: [], y: [] })],
    bars: { start: 0, width: 10, counts: [2, 5, 3], auto_count: 3 },
  })
  paintCurves(ctx, histSettings, histDrawing, layoutFigure(histSettings, histDrawing), 'c2')
  assert.ok(calls.includes('rect'))
  assert.ok(calls.includes('fill'))
})

test('text that is too long ends with … and keeps its unit', () => {
  const room = 30
  assert.equal(fitText('Stress (MPa)', room, 2.8, 'Arial'), 'Stress (MPa)')
  const short = fitText('Engineering stress of the natural rubber (MPa)', room, 2.8, 'Arial')
  assert.match(short, /^Engin.*… \(MPa\)$/)
  assert.ok(textWidth(short, 2.8, 'Arial') <= room)
  assert.doesNotMatch(fitText('Electric field x^{very long superscript}', room, 2.8, 'Arial'), /\{/)
})

test('a legend with long names gets narrower only if it would hide points', () => {
  const name = 'A name that is much longer than the legend can be'
  const widthWith = (x, y) => layoutFigure(makeSettings(), makeDrawing({ curves: [makeCurve({ name, x, y })] })).legend.width
  const wide = widthWith([0, 100], [50, 50])
  // Points in the middle at the top and the bottom are in the way of a wide legend in every corner.
  assert.ok(widthWith([47, 53, 47, 53], [95, 95, 5, 5]) < wide)
})
