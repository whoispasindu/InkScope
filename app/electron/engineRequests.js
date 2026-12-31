/**
 * The complete list of what a screen may ask the engine, with a check for every value.
 * A request with an unknown operation, an unknown value or a wrong type never reaches the engine.
 * Screens never send a path. They send the ID of a file that the user chose, and `chosenFiles.js` knows its path.
 */
const MAX_ROW = 2 ** 40
const MAX_COLUMNS = 16_384

const fail = (what) => {
  throw new Error(`This request is not allowed: ${what}.`)
}
const matches = (pattern) => (value, name) => (typeof value === 'string' && pattern.test(value) ? value : fail(name))
const text = (most) => (value, name) => (typeof value === 'string' && value.length <= most ? value : fail(name))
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
  kind: oneOf('line', 'scatter', 'both', 'stacked', 'column', 'histogram'),
  table,
  x: columnOrNone,
  ys: list(column, 1000),
  right: list(column, 1000),
  group: columnOrNone,
  same_x: oneOf('each', 'mean'),
  offset: number(0, 1000),
  bins: whole(0, 1_000_000),
  bands: list(pair(curve), 10),
  errors: object({ show: oneOf('none', 'sd', 'se', 'ci95'), band: yesOrNo, cap: number(0, 10), width: number(0.1, 10) }),
  x_axis: axis,
  y_axis: axis,
  right_axis: axis,
  connect: oneOf('straight', 'smooth', 'step'),
  grid: yesOrNo,
  legend: yesOrNo,
  legend_at: orNull(pair(number(0, 1))),
  frame: yesOrNo,
  small_ticks: yesOrNo,
  ticks: oneOf('inside', 'outside'),
  page: object({ width: anyNumber, height: anyNumber, font: oneOf('Arial', 'Times New Roman'), size: number(4, 36) }),
  notes: list(object({ x: number(-1000, 1000), y: number(-1000, 1000), text: text(1000) }), 100),
}
const graphSettings = object({ ...settings, styles: namedBy(curve, curveStyle, 1000) })
const graphChanges = partly(object({ ...settings, name: text(1000), styles: namedBy(curve, partly(curveStyle), 1000) }))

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
  change_graph: object({ graph, changes: graphChanges, join: yesOrNo }),
  remove_graph: object({ graph }),
  undo: object({}),
  redo: object({}),
}

/** What `copy_cells` needs. The text goes to the clipboard and not to the screen, so it has its own channel. */
const COPY = object({ table, start: row, count: row, columns })

export function checkCopy(values) {
  return COPY(values, 'copy')
}

/** Returns a checked copy of the values, with every file ID changed into its path. */
export function checkRequest(operation, values, pathOf) {
  if (typeof operation !== 'string' || !Object.hasOwn(ENGINE_REQUESTS, operation)) fail('unknown operation')
  const checked = ENGINE_REQUESTS[operation](values, operation)
  const withPath = ({ file: id, ...rest }) => ({ ...rest, path: pathOf(id) })
  if (operation === 'import_files') return { files: checked.files.map(withPath) }
  return 'file' in checked ? withPath(checked) : checked
}
