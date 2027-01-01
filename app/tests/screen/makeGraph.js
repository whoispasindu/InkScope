export function makeStyle(overrides = {}) {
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

export function makeAxis(overrides = {}) {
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

export function makeCurve(overrides = {}) {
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
    excluded: [],
    groups: [],
    ...overrides,
  }
}

export function makeSettings(overrides = {}) {
  return {
    kind: 'both',
    table: '000000000001',
    x: 'c1',
    ys: ['c2'],
    right: [],
    group: '',
    second: '',
    same_x: 'each',
    offset: 60,
    bins: 0,
    bands: [],
    errors: { show: 'none', band: false, cap: 1.5, width: 0.75 },
    boxes: { reach: 'near', width: 60, mean: false, points: 'all', inside: 'box' },
    marks: { show: 'auto', chosen: [], text: 'stars' },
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
    excluded: true,
    fits: [],
    ...overrides,
  }
}

export function makeDrawing(overrides = {}) {
  return {
    curves: [makeCurve()],
    fits: [],
    bars: null,
    x_axis: makeAxis({ title: 'Strain (%)' }),
    y_axis: makeAxis({ title: 'Stress (MPa)' }),
    right_axis: null,
    left_out: 0,
    mixed_units: [],
    errors_from: 'nothing',
    marks: null,
    ...overrides,
  }
}

export function makePanel(overrides = {}) {
  const width = overrides.width ?? overrides.settings?.page.width ?? 90
  const height = overrides.height ?? overrides.settings?.page.height ?? 60
  const settings = 'settings' in overrides ? overrides.settings : makeSettings({ page: { width, height, font: 'Arial', size: 9 } })
  const drawing = 'drawing' in overrides ? overrides.drawing : makeDrawing()
  return {
    x: 0,
    y: 0,
    width,
    height,
    column: 0,
    row: 0,
    span: 1,
    letter: 'a',
    graph: 'g1',
    name: 'Graph 1',
    problem: '',
    changed: false,
    x_hidden: false,
    x_above: false,
    ...overrides,
    settings,
    drawing,
  }
}

export function makeFigure(overrides = {}) {
  const panels = overrides.panels ?? [makePanel()]
  return {
    id: 'f1',
    name: 'Figure 1',
    width: 180,
    height: 120,
    font: 'Arial',
    size: 9,
    align: true,
    can_share_x: false,
    ...overrides,
    panels,
  }
}
