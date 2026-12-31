import assert from 'node:assert/strict'
import { test } from 'node:test'
import { caption } from '../../src/shared/graph/panel/caption.ts'
import { dateFieldText, readDate, readNumber } from '../../src/shared/graph/panel/units.ts'

function baseStyle(overrides = {}) {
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

function baseSettings(overrides = {}) {
  const axis = { title: null, low: null, high: null, step: null, log: false }
  return {
    kind: 'line',
    table: 't1',
    x: 'c1',
    ys: ['c2'],
    right: [],
    group: '',
    same_x: 'each',
    offset: 60,
    bins: 0,
    bands: [],
    errors: { show: 'none', band: false, cap: 1.5, width: 0.75 },
    x_axis: axis,
    y_axis: axis,
    right_axis: axis,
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
    excluded: true,
    fits: [],
    ...overrides,
  }
}

function baseAxis() {
  return {
    title: '',
    auto_title: '',
    kind: 'number',
    low: 0,
    high: 10,
    log: false,
    auto: { low: 0, high: 10, step: 2 },
    ticks: [],
    small_ticks: [],
    not_shown: 0,
  }
}

function baseCurve(overrides = {}) {
  return {
    key: 'c2',
    name: 'Stress',
    column: 'c2',
    x_column: 'c1',
    right: false,
    style: baseStyle(),
    points: 5,
    ordered: true,
    lifted: 0,
    x: [1, 2, 3, 4, 5],
    y: [2, 4, 6, 8, 10],
    row_id: [],
    excluded: [],
    error: null,
    n: null,
    ...overrides,
  }
}

function baseDrawing(overrides = {}) {
  return {
    curves: [baseCurve()],
    bars: null,
    x_axis: baseAxis(),
    y_axis: baseAxis(),
    right_axis: null,
    fits: [],
    left_out: 0,
    mixed_units: [],
    errors_from: 'nothing',
    ...overrides,
  }
}

test('readNumber reads decimals, commas, exponents and rejects invalid text', () => {
  assert.equal(readNumber(''), null)
  assert.equal(readNumber('   '), null)
  assert.equal(readNumber('2.5'), 2.5)
  assert.equal(readNumber(' 2,5 '), 2.5)
  assert.equal(readNumber('-0,25'), -0.25)
  assert.equal(readNumber('+3'), 3)
  assert.equal(readNumber('.5'), 0.5)
  assert.equal(readNumber('5.'), 5)
  assert.equal(readNumber('1e-3'), 0.001)
  assert.equal(readNumber(' 1,5E+2 '), 150)
  assert.equal(readNumber('−4.2'), -4.2)
  assert.equal(Object.is(readNumber('-0'), 0), true)

  assert.equal(readNumber('abc'), 'wrong')
  assert.equal(readNumber('1,2,3'), 'wrong')
  assert.equal(readNumber('1 2'), 'wrong')
  assert.equal(readNumber('0x10'), 'wrong')
  assert.equal(readNumber('Infinity'), 'wrong')
  assert.equal(readNumber('NaN'), 'wrong')
  assert.equal(readNumber('1e999'), 'wrong')
  assert.equal(readNumber('.'), 'wrong')
  assert.equal(readNumber('-'), 'wrong')
})

test('readDate and dateFieldText convert UTC dates to microseconds and back', () => {
  assert.equal(readDate(''), null)
  assert.equal(readDate('   '), null)

  const dayUs = readDate('2026-01-31')
  assert.equal(dayUs, Date.UTC(2026, 0, 31) * 1000)
  assert.equal(dateFieldText(dayUs), '2026-01-31')

  const hmUs = readDate('2026-01-31 14:30')
  assert.equal(hmUs, Date.UTC(2026, 0, 31, 14, 30) * 1000)
  assert.equal(dateFieldText(hmUs), '2026-01-31 14:30')

  const hmsUs = readDate('2026-01-31 14:30:05')
  assert.equal(hmsUs, Date.UTC(2026, 0, 31, 14, 30, 5) * 1000)
  assert.equal(dateFieldText(hmsUs), '2026-01-31 14:30:05')

  assert.equal(dateFieldText(readDate(' 2026-01-31T08:05 ')), '2026-01-31 08:05')
  assert.equal(readDate('1970-01-01'), 0)
  assert.equal(dateFieldText(0), '1970-01-01')
  assert.equal(dateFieldText(readDate('1969-12-31')), '1969-12-31')
  assert.equal(dateFieldText(readDate('2024-02-29')), '2024-02-29')

  assert.equal(readDate('2026-02-29'), 'wrong')
  assert.equal(readDate('2026-04-31'), 'wrong')
  assert.equal(readDate('2026-13-01'), 'wrong')
  assert.equal(readDate('2026-01-31 24:00'), 'wrong')
  assert.equal(readDate('2026-01-31 14:60'), 'wrong')
  assert.equal(readDate('31/01/2026'), 'wrong')
  assert.equal(readDate('not a date'), 'wrong')
})

test('caption describes repeated XY rows with constant and varying n', () => {
  const sdSettings = baseSettings({ same_x: 'mean', errors: { show: 'sd', band: false, cap: 1.5, width: 0.75 } })
  const sameN = baseDrawing({ errors_from: 'rows', curves: [baseCurve({ n: [3, 3, 3] })] })
  assert.equal(caption(sdSettings, sameN), 'Points show the mean of 3 rows with the same X. Error bars show the standard deviation (n = 3).')

  const seSettings = baseSettings({ same_x: 'mean', errors: { show: 'se', band: false, cap: 1.5, width: 0.75 } })
  const variedN = baseDrawing({ errors_from: 'rows', curves: [baseCurve({ n: [3, 5, 7] })] })
  assert.equal(caption(seSettings, variedN), 'Points show the mean of rows with the same X. Error bars show the standard error (n = 3 to 7).')

  const bandSettings = baseSettings({ same_x: 'mean', errors: { show: 'ci95', band: true, cap: 1.5, width: 0.75 } })
  assert.equal(
    caption(bandSettings, sameN),
    'Points show the mean of 3 rows with the same X. The shaded band shows the 95% confidence interval (n = 3).',
  )

  const noErrMean = baseSettings({ same_x: 'mean', errors: { show: 'none', band: false, cap: 1.5, width: 0.75 } })
  assert.equal(caption(noErrMean, sameN), 'Points show the mean of 3 rows with the same X (n = 3).')
})

test('caption omits n for error columns and handles single rows, columns and histograms', () => {
  const colErrors = baseDrawing({ errors_from: 'columns', curves: [baseCurve({ n: [3, 3, 3] })] })
  assert.equal(
    caption(baseSettings({ errors: { show: 'sd', band: false, cap: 1.5, width: 0.75 } }), colErrors),
    'Error bars show the standard deviation.',
  )
  assert.equal(
    caption(baseSettings({ errors: { show: 'se', band: true, cap: 1.5, width: 0.75 } }), colErrors),
    'The shaded band shows the standard error.',
  )
  assert.equal(caption(baseSettings(), colErrors), 'Each point is one row of the table.')

  assert.equal(caption(baseSettings(), baseDrawing()), 'Each point is one row of the table.')
  assert.equal(caption(baseSettings({ kind: 'stacked' }), baseDrawing()), 'Each point is one row of the table.')

  const columnDrawing = baseDrawing({
    errors_from: 'rows',
    curves: [
      baseCurve({ key: '=A', name: 'A', n: [3] }),
      baseCurve({ key: '=B', name: 'B', n: [7] }),
      baseCurve({ key: '=C', name: 'C', n: [20], style: baseStyle({ show: false }) }),
    ],
  })
  assert.equal(
    caption(baseSettings({ kind: 'column', errors: { show: 'sd', band: false, cap: 1.5, width: 0.75 } }), columnDrawing),
    'Columns show the mean of each group. Error bars show the standard deviation (n = 3 to 7).',
  )
  assert.equal(caption(baseSettings({ kind: 'column' }), columnDrawing), 'Columns show the mean of each group (n = 3 to 7).')

  const withSd = baseSettings({ kind: 'column', errors: { show: 'sd', band: false, cap: 1.5, width: 0.75 } })
  const groups = (...counts) => baseDrawing({ errors_from: 'rows', curves: counts.map((n) => baseCurve({ key: `=${n}`, n: [n] })) })
  assert.equal(caption(withSd, groups(1, 1)), 'Columns show the mean of each group (n = 1).')
  assert.equal(
    caption(withSd, groups(1, 4)),
    'Columns show the mean of each group. Error bars show the standard deviation (n = 1 to 4). A single measurement has no error bar.',
  )

  const histDrawing = baseDrawing({
    bars: { start: 0, width: 5, counts: [100, 150, 83], auto_count: 10 },
  })
  assert.equal(caption(baseSettings({ kind: 'histogram' }), histDrawing), 'Bars show the number of rows in each range (n = 333).')
})
