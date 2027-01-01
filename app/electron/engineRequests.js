/**
 * The complete list of what a screen may ask the engine, with a check for every value.
 * A request with an unknown operation, an unknown value or a wrong type never reaches the engine.
 * Screens never send a path. They send the ID of a file that the user chose, and `chosenFiles.js` knows its path.
 */
const MAX_ROW = 2 ** 40
const MAX_COLUMNS = 16_384
const MOST_PAPER_TEXT = 2 * 1024 * 1024

const fail = (what) => {
  throw new Error(`This request is not allowed: ${what}.`)
}
const matches = (pattern) => (value, name) => (typeof value === 'string' && pattern.test(value) ? value : fail(name))
const text = (most) => (value, name) => (typeof value === 'string' && value.length <= most ? value : fail(name))
/** One name, never a way to another folder. The engine checks every other rule for names of files. */
const fileName = (most) => (value, name) => (/[/\\\p{Cc}]/u.test(text(most)(value, name)) ? fail(name) : value)
const whole = (least, most) => (value, name) => (Number.isInteger(value) && value >= least && value <= most ? value : fail(name))
const oneOf = (...allowed) => (value, name) => (allowed.includes(value) ? value : fail(name))
const yesOrNo = oneOf(true, false)
const orNull = (check) => (value, name) => (value === null ? null : check(value, name))
const number = (least, most) => (value, name) => (typeof value === 'number' && value >= least && value <= most ? value : fail(name))
const optional = (check) => Object.assign((value, name) => check(value, name), { optional: true })
const list = (check, most, least = 0) => (value, name) =>
  Array.isArray(value) && value.length >= least && value.length <= most ? value.map((item) => check(item, name)) : fail(name)

/** An object with exactly these parts. The result is a new object, so nothing else can travel with it. */
const object = (parts) => {
  const check = (value, name) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(name)
    for (const key of Object.keys(value)) if (!Object.hasOwn(parts, key)) fail(`${name} has the unknown part “${key.slice(0, 40)}”`)
    const checked = {}
    for (const [key, checkPart] of Object.entries(parts)) {
      if (value[key] !== undefined) checked[key] = checkPart(value[key], key)
      else if (!checkPart.optional) fail(`${name} needs “${key}”`)
    }
    return checked
  }
  return Object.assign(check, { parts })
}

/** An object with any number of names, all checked in the same way. */
const namedBy = (checkKey, checkValue, most) => (value, name) => {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length > most) fail(name)
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [checkKey(key, name), checkValue(item, name)]))
}

/** The same object, but every part may be left out, also inside its parts. */
const partly = (check) => (check.parts ? object(Object.fromEntries(Object.entries(check.parts).map(([key, part]) => [key, optional(partly(part))]))) : check)

const table = matches(/^[0-9a-f]{12}$/)
const column = matches(/^c[1-9]\d{0,5}$/)
const file = matches(/^[0-9a-f-]{36}$/)
const row = whole(0, MAX_ROW)
const columns = list(column, MAX_COLUMNS, 1)
const kind = oneOf('number', 'text', 'date')
const role = oneOf('X', 'Y', 'Y error', 'Label')
const name = text(200)

const columnChoice = object({
  name: optional(name),
  unit: optional(name),
  kind: optional(kind),
  role: optional(role),
  use: optional(yesOrNo),
  date_order: optional(oneOf('ymd', 'dmy', 'mdy')),
})
const columnChoices = namedBy(matches(/^\d{1,5}$/), columnChoice, MAX_COLUMNS)
const importChoices = object({
  encoding: optional(text(40)),
  separator: optional(oneOf('comma', 'semicolon', 'tab', 'space')),
  decimal: optional(oneOf('point', 'comma')),
  names_row: optional(orNull(whole(1, 1000))),
  units: optional(oneOf('brackets', 'next', 'none')),
  first_row: optional(whole(1, 100_000)),
  missing: optional(list(text(100), 100)),
  sheet: optional(text(100)),
  range: optional(text(40)),
  table_name: optional(name),
  columns: optional(columnChoices),
})

const graph = matches(/^[0-9a-f]{12}$/)
const curve = matches(/^(c[1-9]\d{0,5}|=[^]{0,300})$/)
const pair = (check) => list(check, 2, 2)
const anyNumber = number(-1e300, 1e300)
const columnOrNone = matches(/^(c[1-9]\d{0,5})?$/)
const axis = object({ title: orNull(text(500)), low: orNull(anyNumber), high: orNull(anyNumber), step: orNull(anyNumber), log: yesOrNo })
const curveStyle = object({
  color: matches(/^#[0-9a-f]{6}$/),
  shape: oneOf('circle', 'square', 'triangle', 'diamond', 'down'),
  size: number(0.5, 40),
  width: number(0.1, 20),
  dash: oneOf('solid', 'dashed', 'dotted'),
  hollow: yesOrNo,
  show: yesOrNo,
  name,
})
/** The same parts as `GraphSettings` in `engine/inkscope/graph_records.py`. The engine explains wrong numbers to the user. */
const settings = {
  kind: oneOf('line', 'scatter', 'both', 'stacked', 'column', 'histogram', 'box', 'violin', 'values'),
  table,
  x: columnOrNone,
  ys: list(column, 1000),
  right: list(column, 1000),
  group: columnOrNone,
  second: columnOrNone,
  same_x: oneOf('each', 'mean'),
  offset: number(0, 1000),
  bins: whole(0, 1_000_000),
  bands: list(pair(curve), 10),
  errors: object({ show: oneOf('none', 'sd', 'se', 'ci95'), band: yesOrNo, cap: number(0, 10), width: number(0.1, 10) }),
  boxes: object({ reach: oneOf('near', 'all', 'most'), width: number(10, 100), mean: yesOrNo, points: oneOf('all', 'outside', 'none'), inside: oneOf('box', 'lines', 'none') }),
  marks: object({ show: oneOf('auto', 'all', 'clear', 'chosen'), chosen: list(pair(curve), 200), text: oneOf('stars', 'p') }),
  x_axis: axis,
  y_axis: axis,
  right_axis: axis,
  connect: oneOf('straight', 'smooth', 'step'),
  grid: yesOrNo,
  legend: yesOrNo,
  excluded: yesOrNo,
  fits: list(matches(/^[0-9a-f]{12}$/), 20),
  legend_at: orNull(pair(number(0, 1))),
  frame: yesOrNo,
  small_ticks: yesOrNo,
  ticks: oneOf('inside', 'outside'),
  page: object({ width: anyNumber, height: anyNumber, font: oneOf('Arial', 'Times New Roman'), size: number(4, 36) }),
  notes: list(object({ x: number(-1000, 1000), y: number(-1000, 1000), text: text(1000) }), 100),
}
const graphSettings = object({ ...settings, styles: namedBy(curve, curveStyle, 1000) })
const graphChanges = partly(object({ ...settings, name: text(1000), styles: namedBy(curve, partly(curveStyle), 1000) }))

/** The same parts as `FigureSettings` and `OWN_IN_PANEL` in `engine/inkscope/figure_records.py`. */
const figure = matches(/^[0-9a-f]{12}$/)
const { page: _page, notes: _notes, table: _table, x: _x, ys: _ys, right: _right, group: _group, second: _second, same_x: _sameX, offset: _offset, bands: _bands, excluded: _excluded, fits: _fits, ...inPanel } = settings
const panelChanges = partly(object({ ...inPanel, styles: namedBy(curve, partly(curveStyle), 1000) }))
const pageStyle = {
  font: oneOf('Arial', 'Times New Roman'),
  size: number(4, 36),
  letters: oneOf('a', 'A', '(a)', 'none'),
  colors: oneOf('own', 'safe', 'bw'),
}
const figureParts = {
  ...pageStyle,
  layout: oneOf('two', 'stack', 'top', 'three', 'four', 'six'),
  width: anyNumber,
  panel_height: anyNumber,
  gap: anyNumber,
  align: yesOrNo,
  share_x: yesOrNo,
  caption: orNull(text(10_000)),
  panels: list(object({ graph: matches(/^([0-9a-f]{12})?$/), changes: panelChanges }), 6, 6),
}
const figureChanges = partly(object(figureParts))
const figureWidth = number(0, 300)

/** The same parts as `CurveSettings` and `SignalSettings` in `engine/inkscope/fit_settings.py`. The engine reads an equation, and never runs it as code. */
const parameterName = matches(/^[A-Za-z][A-Za-z0-9_]{0,999}$/)
const curveSettings = object({
  function: oneOf('gaussian', 'lorentzian', 'decay', 'rise', 'power', 'polynomial', 'own'),
  order: whole(2, 6),
  equation: text(1000),
  weights: oneOf('same', 'counts', 'relative'),
  parameters: list(object({ name: parameterName, start: orNull(anyNumber), low: orNull(anyNumber), high: orNull(anyNumber), fixed: yesOrNo }), 50),
})
const places = list(object({ curve, x: anyNumber }), 500)
const signalSettings = object({
  smoothing: oneOf('none', 'polynomial', 'mean'),
  width: whole(3, 201),
  order: whole(2, 4),
  baseline: oneOf('none', 'auto', 'ends', 'points'),
  stiffness: whole(3, 9),
  knots: list(object({ curve, x: anyNumber, y: anyNumber }), 500),
  direction: oneOf('up', 'down'),
  least: number(0, 100),
  apart: orNull(number(0, 1e300)),
  shape: oneOf('none', 'gaussian', 'lorentzian'),
  added: places,
  removed: places,
})

/** The same parts as `CompareSettings` in `engine/inkscope/compare_settings.py`. */
const compareSettings = object({
  question: oneOf('one', 'two', 'pairs', 'many', 'again', 'factors'),
  test: oneOf('', 'one_t', 'signed_rank', 'welch_t', 'student_t', 'mann_whitney', 'paired_t', 'welch_anova', 'anova', 'kruskal', 'friedman', 'two_way'),
  groups: list(curve, 100),
  number: anyNumber,
  second: columnOrNone,
  side: oneOf('two', 'less', 'greater'),
  squares: whole(1, 3),
  pairs: oneOf('all', 'control', 'none'),
  control: matches(/^(c[1-9]\d{0,5}|=[^]{0,300})?$/),
  cells: oneOf('second_in_first', 'first_in_second', 'first', 'second'),
  correction: oneOf('tukey', 'games_howell', 'holm', 'bonferroni', 'bh', 'none'),
})

/** The same parts as `AnalysisSettings` in `engine/inkscope/analysis_records.py`. */
const analysis = matches(/^[0-9a-f]{12}$/)
const analysisParts = {
  kind: oneOf('statistics', 'line', 'area', 'highest', 'curve', 'peaks', 'smooth', 'compare'),
  table,
  ys: list(column, 1000),
  x: columnOrNone,
  group: columnOrNone,
  range: oneOf('all', 'x', 'rows'),
  start: anyNumber,
  end: anyNumber,
  percent: yesOrNo,
  gap: oneOf('stop', 'join'),
  decimals: whole(-1, 10),
  curve: curveSettings,
  signal: signalSettings,
  compare: compareSettings,
}
const analysisSettings = object(analysisParts)
const cells = list(object({ row, column }), 10_000, 1)
const reason = text(1000)

/** Where lines and texts stand on the paper, in mm. The screen has measured them, and the engine draws them in the final figure. */
const mm = number(-2000, 2000)
const length = number(0, 2000)
const box = object({ left: mm, top: mm, width: length, height: length })
const color = matches(/^#[0-9a-f]{6}$/)
const lines = object({ color, width: number(0, 5), ends: list(list(mm, 4, 4), 5000) })
const markTexts = list(
  object({
    x: mm, y: mm, text: text(1000), size: number(0.1, 100), color, bold: yesOrNo,
    align: oneOf('left', 'middle', 'right'), turn: oneOf('none', 'up', 'down'),
  }),
  5000,
)
const legend = object({ box, keys: list(object({ curve, left: mm, right: mm, y: mm }), 1000), texts: markTexts })
const marks = object({
  panels: list(object({ place: whole(0, 5), plot: box, bar_width: length, grid: lines, frame: lines, marks: lines, legend: orNull(legend), texts: markTexts }), 6),
  texts: markTexts,
})

export const ENGINE_REQUESTS = {
  ping: object({}),
  list_sheets: object({ file }),
  read_lines: object({ file, encoding: text(40) }),
  preview_import: object({ file, choices: importChoices }),
  import_files: object({ files: list(object({ file, keep: oneOf('copy', 'link'), tables: list(importChoices, 1000, 1) }), 1000, 1) }),
  check_sources: object({}),
  read_rows: object({ table, start: row, count: whole(0, 2000), columns: list(column, 400, 1) }),
  read_rejected: object({ table, start: row, count: whole(0, 2000) }),
  find_row: object({ table, row_id: row }),
  set_view: object({
    table,
    sort: orNull(object({ column, descending: yesOrNo })),
    filter: orNull(object({ column, test: oneOf('at_least', 'at_most', 'is', 'contains'), value: name })),
  }),
  statistics: object({ table, start: row, count: row, columns }),
  column_statistics: object({ table, column }),
  quick_look: object({ table, column }),
  set_cell: object({ table, row, column, text: text(32_767) }),
  paste: object({ table, row, column, text: text(50_000_000) }),
  clear_cells: object({ table, start: row, count: row, columns }),
  fill: object({ table, start: row, count: row, columns, from: row, from_count: row }),
  add_column: object({ table, name, kind, formula: text(1000) }),
  change_column: object({
    table,
    column,
    changes: object({
      name: optional(name),
      unit: optional(name),
      comment: optional(text(2000)),
      role: optional(role),
      decimals: optional(whole(-1, 10)),
      formula: optional(text(1000)),
    }),
  }),
  remove_column: object({ table, column }),
  rename_table: object({ table, name }),
  draw_graph: object({ graph: graphSettings }),
  suggest_graph: object({ table }),
  graph_kinds: object({ graph: graphSettings }),
  add_graph: object({ name: text(1000), graph: graphSettings }),
  change_graph: object({ graph, changes: graphChanges }),
  remove_graph: object({ graph }),
  color_curves: object({ graph: graphSettings, colors: oneOf('safe', 'bw') }),
  exclude_values: object({ table, cells, reason }),
  put_back_values: object({ table, cells }),
  run_analysis: object({ analysis: analysisSettings, without: optional(cells) }),
  move_analysis: object({ analysis: analysisSettings, table }),
  add_analysis: object({ name: text(1000), analysis: analysisSettings }),
  change_analysis: object({ analysis, changes: partly(object({ ...analysisParts, name: text(1000) })) }),
  remove_analysis: object({ analysis }),
  exclude_points: object({ analysis: analysisSettings, key: curve, reason }),
  graphs_for_line: object({ analysis }),
  sheet_from_results: object({ analysis }),
  add_figure: object({ name: text(1000), changes: figureChanges }),
  change_figure: object({ figure, changes: partly(object({ ...figureParts, name: text(1000) })) }),
  change_panel: object({ figure, place: whole(0, 5), changes: orNull(panelChanges) }),
  remove_figure: object({ figure }),
  draw_figure: object({ figure, width: figureWidth }),
  final_figure: object({ figure, width: figureWidth, marks, dpi: whole(50, 600), transparent: yesOrNo }),
  undo: object({}),
  redo: object({}),
}

/** What `copy_cells` needs. The text goes to the clipboard and not to the screen, so it has its own channel. */
const COPY = object({ table, start: row, count: row, columns })
const COPY_RESULTS = object({ analysis })
const COPY_TEXT = text(20_000)

export const checkCopy = (values) => COPY(values, 'copy')
export const checkResultsCopy = (values) => COPY_RESULTS(values, 'copy')
/** A sentence, a caption or a LaTeX command that the screen shows already */
export const checkTextCopy = (words) => COPY_TEXT(words, 'copy')

// The next ones save files. They have their own channels too, because only `exports.js` knows the folders.
const folder = whole(0, 100_000)
const FIGURE_NAMES = object({ folder, names: list(fileName(300), 500) })
const FIGURE_FILES = object({
  folder,
  dpi: whole(50, 1200),
  transparent: yesOrNo,
  svg_text: yesOrNo,
  old: oneOf('ask', 'keep', 'replace'),
  figures: list(object({ figure, width: figureWidth, name: fileName(200), marks, kinds: list(oneOf('pdf', 'svg', 'png', 'tiff', 'csv'), 5, 1) }), 100, 1),
})
const SHEET_EXPORT = object({ table, name: text(1000) })
const RESULTS_EXPORT = object({ analysis, name: text(1000) })

/** The complete list for the Manuscript tab. `papers.js` adds the folder of the paper, because only the app knows what the user chose. */
const item = matches(/^[0-9a-f]{12}$/)
const paperFile = text(1000)
const mark = matches(/^[0-9a-f]{64}$/)
const PAPER_REQUESTS = {
  paper: object({}),
  paper_results: object({ report: item }),
  draw_paper_figure: object({ figure: item, marks }),
  paper_picture: object({ file: item }),
  link_number: object({ report: item, result: text(2000), name: text(200), decimals: whole(0, 10) }),
  link_figure: object({ figure: item, file: item }),
  change_number_link: object({ link: item, name: optional(text(200)), decimals: optional(whole(0, 10)) }),
  remove_link: object({ link: item }),
  approve_paper: object({
    causes: list(matches(/^([0-9a-f]{12}|decimals)$/), 1000, 1),
    note: text(1000),
    read: list(text(2000), 5000),
    figures: list(object({ link: item, file: item }), 2000),
    seen: mark,
  }),
  go_back_in_paper: object({ version: whole(1, 5000) }),
  use_own_files: object({}),
  write_paper_files: object({}),
  unlink_paper: object({}),
  paper_source: object({ known: namedBy(paperFile, mark, 1000) }),
  save_paper_text: object({ file: paperFile, text: text(MOST_PAPER_TEXT), mark }),
  keep_paper_text: object({ file: paperFile, text: text(MOST_PAPER_TEXT) }),
  add_paper_text: object({ file: paperFile }),
  paper_image: object({ file: paperFile }),
  start_paper: object({ title: text(300), layout: oneOf('two', 'one', 'empty') }),
}
const COMPILE = object({ download: yesOrNo })
const PAPER_LINK = object({ source: oneOf('folder', 'copy'), folder, main: text(1000) })

const PAGE_STYLE = object({ name: text(60), ...pageStyle })

export const checkFigureNames = (values) => FIGURE_NAMES(values, 'names')
export const checkFigureFiles = (values) => FIGURE_FILES(values, 'export')
export const checkSheetExport = (values) => SHEET_EXPORT(values, 'sheet')
export const checkResultsExport = (values) => RESULTS_EXPORT(values, 'results')
export const checkPageStyle = (values) => PAGE_STYLE(values, 'style')

export const checkCompile = (values) => COMPILE(values, 'compile')
export const checkPaperLink = (values) => PAPER_LINK(values, 'paper')

export function checkPaperRequest(operation, values) {
  if (typeof operation !== 'string' || !Object.hasOwn(PAPER_REQUESTS, operation)) fail('unknown operation')
  return PAPER_REQUESTS[operation](values, operation)
}

/** Returns a checked copy of the values, with every file ID changed into its path. */
export function checkRequest(operation, values, pathOf) {
  if (typeof operation !== 'string' || !Object.hasOwn(ENGINE_REQUESTS, operation)) fail('unknown operation')
  const checked = ENGINE_REQUESTS[operation](values, operation)
  const withPath = ({ file: id, ...rest }) => ({ ...rest, path: pathOf(id) })
  if (operation === 'import_files') return { files: checked.files.map(withPath) }
  return 'file' in checked ? withPath(checked) : checked
}
