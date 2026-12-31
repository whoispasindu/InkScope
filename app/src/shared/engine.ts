/** The only way from a screen to the app and the engine. See `electron/preload.cjs` for the same list on the other side. */

export type Kind = 'number' | 'text' | 'date'
export type Role = 'X' | 'Y' | 'Y error' | 'Label'
export type Cell = number | string | null
export type Appearance = 'light' | 'dark' | 'system'

export interface ChosenFile {
  id: string
  name: string
  size: number
}

/** Settings of an import. A choice that is left out is detected by the engine. */
export interface ImportChoices {
  encoding?: string
  separator?: 'comma' | 'semicolon' | 'tab' | 'space'
  decimal?: 'point' | 'comma'
  names_row?: number | null
  units?: 'brackets' | 'next' | 'none'
  first_row?: number
  missing?: string[]
  sheet?: string
  range?: string
  table_name?: string
  /** By position in the file: '0' is the first column. */
  columns?: Record<string, { name?: string; unit?: string; kind?: Kind; role?: Role; use?: boolean; date_order?: 'ymd' | 'dmy' | 'mdy' }>
}

export interface PreviewColumn {
  index: number
  id: string
  letter: string
  name: string
  unit: string
  kind: Kind
  role: Role
  use: boolean
  date_order: 'ymd' | 'dmy' | 'mdy'
  looks_empty: boolean
  missing: number
  rejected: number
  /** Text only because its numbers use the other decimal mark */
  other_decimal: boolean
}

export interface Preview {
  /** What the engine detected, together with the user's own choices */
  settings: Required<Pick<ImportChoices, 'names_row' | 'units' | 'first_row' | 'missing'>> & Pick<ImportChoices, 'encoding' | 'separator' | 'decimal' | 'sheet' | 'range'>
  columns: PreviewColumn[]
  shown: {
    file_row: number[]
    /** Only the columns with `use`. Missing and refused cells are null. */
    cells: Record<string, Cell[]>
    /** Refused cells in these rows. `row_id` 1 is the first shown row. */
    wrong: { row_id: number; column: string; text: string; reason: string }[]
  }
  /** Refused cells with the same text, the largest group first, at most three */
  groups: { text: string; reason: string; count: number; column: string[]; file_row: number; first_name: string }[]
  group_count: number
  problem_count: number
  /** Rows in the part that was read: at most 1,000 rows of the file */
  rows: number
  empty_rows: number
  whole_file: boolean
}

export interface ImportProgress {
  file: number
  files: number
  step: 'original' | 'table'
  /** From 0 to 1, for this file */
  done: number
  rows: number
}

export interface Column {
  id: string
  /** A, B, … AA */
  letter: string
  kind: Kind
  name: string
  unit: string
  comment: string
  role: Role
  /** -1 means automatic */
  decimals: number
  /** With column letters. Empty for a column that is not calculated. */
  formula: string
  /** Added in the worksheet, so it can be removed again */
  added: boolean
}

export interface Table {
  id: string
  name: string
  source: string
  rows: number
  /** Cells of the original file that could not be read */
  rejected: number
  edited: number
  columns: Column[]
  /** Null while all rows are shown in their own order */
  view: { rows: number; sort: Sort | null; filter: Filter | null } | null
}

export type GraphKind = 'line' | 'scatter' | 'both' | 'stacked' | 'column' | 'histogram'
export type ErrorKind = 'none' | 'sd' | 'se' | 'ci95'

/** How one curve looks. Sizes and widths are in points. */
export interface CurveStyle {
  color: string
  shape: 'circle' | 'square' | 'triangle' | 'diamond' | 'down'
  size: number
  width: number
  dash: 'solid' | 'dashed' | 'dotted'
  hollow: boolean
  show: boolean
  /** Empty takes the name from the data. */
  name: string
}

/** What is null is chosen by the engine. Dates are microseconds since 1970. */
export interface AxisSettings {
  title: string | null
  low: number | null
  high: number | null
  step: number | null
  log: boolean
}

/** All settings of a graph. `engine/inkscope/graph_records.py` explains each part. */
export interface GraphSettings {
  kind: GraphKind
  table: string
  /** Empty takes the nearest X column on the left of each Y column. */
  x: string
  ys: string[]
  /** The Y columns that use the axis on the right */
  right: string[]
  group: string
  /** `mean` joins the rows with the same X. */
  same_x: 'each' | 'mean'
  /** Of stacked curves, in percent of the largest curve */
  offset: number
  /** 0 is automatic. */
  bins: number
  /** Pairs of curve keys. The area between the two curves is shaded. */
  bands: [string, string][]
  errors: { show: ErrorKind; band: boolean; cap: number; width: number }
  x_axis: AxisSettings
  y_axis: AxisSettings
  right_axis: AxisSettings
  connect: 'straight' | 'smooth' | 'step'
  grid: boolean
  legend: boolean
  /** From 0 to 1 inside the axes. Null chooses the emptiest corner. */
  legend_at: [number, number] | null
  frame: boolean
  small_ticks: boolean
  ticks: 'inside' | 'outside'
  /** In millimetres. The text size is in points. */
  page: { width: number; height: number; font: 'Arial' | 'Times New Roman'; size: number }
  /** In millimetres from the left and top of the page */
  notes: { x: number; y: number; text: string }[]
  /** By the key of the curve: the ID of its Y column, or `=` and the name of its group */
  styles: Record<string, CurveStyle>
}

export interface Graph extends GraphSettings {
  id: string
  name: string
}

/** Any part can be left out, also a part of a part. */
export type GraphChanges = {
  [K in keyof Omit<Graph, 'id' | 'styles' | 'errors' | 'x_axis' | 'y_axis' | 'right_axis' | 'page'>]?: Graph[K]
} & { [K in 'errors' | 'x_axis' | 'y_axis' | 'right_axis' | 'page']?: Partial<Graph[K]> } & { styles?: Record<string, Partial<CurveStyle>> }

/** One curve, one group of a column graph, or the bars of a histogram, ready to draw */
export interface DrawnCurve {
  key: string
  name: string
  /** The IDs of its columns. For a column graph or a histogram, `x_column` is empty. */
  column: string
  x_column: string
  right: boolean
  /** The style in the settings, or a new one for a curve that has none yet */
  style: CurveStyle
  /** How many points it has in the data. Very long curves are drawn with fewer. */
  points: number
  /** False if X goes back and forth, so a line would cross itself. */
  ordered: boolean
  /** How far a stacked curve is moved up. `y` already has it. */
  lifted: number
  x: number[]
  y: number[]
  /** The row of each point. Empty if a point stands for more than one row. */
  row_id: number[]
  /** Half the length of each error bar, or null without error bars. A point without an error has null. */
  error: (number | null)[] | null
  /** How many rows each point stands for, or null if each point is one row */
  n: number[] | null
}

export interface DrawnAxis {
  title: string
  auto_title: string
  kind: 'number' | 'date' | 'names'
  low: number
  high: number
  log: boolean
  /** What the engine chose or would choose. The step is null on a logarithmic or a date axis. */
  auto: { low: number; high: number; step: number | null }
  ticks: { at: number; text: string }[]
  small_ticks: number[]
  /** Points that this axis cannot show, because they are zero or below on a logarithmic scale */
  not_shown: number
}

export interface Drawing {
  curves: DrawnCurve[]
  /** Of a histogram: the left edge of the first bar, the width of a bar, and the number of rows in each */
  bars: { start: number; width: number; counts: number[]; auto_count: number } | null
  x_axis: DrawnAxis
  y_axis: DrawnAxis
  right_axis: DrawnAxis | null
  /** Rows of the table that are not drawn because a value is missing */
  left_out: number
  /** The different units on the left axis, if there is more than one */
  mixed_units: string[]
  /** Where error bars come from: from repeated rows, from error columns, or there is nothing to show */
  errors_from: 'rows' | 'columns' | 'nothing'
}

export interface Source {
  id: string
  name: string
  keep: 'copy' | 'link'
}

export interface Project {
  id: string
  name: string
  folder: string
  tables: Table[]
  sources: Source[]
  graphs: Graph[]
  can_undo: boolean
  can_redo: boolean
  saved: boolean
}

export interface RecentProject {
  id: string
  name: string
  folder: string
  tables: number
  opened: string
  found: boolean
}

export interface Sort {
  column: string
  descending: boolean
}

export interface Filter {
  column: string
  test: 'at_least' | 'at_most' | 'is' | 'contains'
  value: string
}

export interface RowBlock {
  row_id: number[]
  cells: Record<string, Cell[]>
  /** Edited cells: the position in this block, the column, and the value before the edit */
  edited: { row: number; column: string; before: Cell }[]
}

export interface Statistics {
  count: number
  /** Null if the columns have different units, or if there are no numbers */
  mean: number | null
  sd: number | null
  min: number | null
  max: number | null
  mixed_units: boolean
}

export interface QuickLook {
  x_name: string
  x_unit: string
  /** A date is given in microseconds since 1970. */
  x_kind: Kind
  /** False if X goes back and forth. Then the points are not joined. */
  ordered: boolean
  curves: { column: string; x: number[]; y: number[] }[]
  /** The smallest and largest value of all curves */
  x_range: [number, number]
  y_range: [number, number]
}

/** The answer to every change: the new project, and a sentence if something was left out. */
export interface Changed {
  project: Project
  note: string
}

export type ChangedGraph = Changed & {
  /** The ID of the graph that changed, or empty */
  graph: string
}

export type EngineEvent = { event: 'saved' } | { event: 'not_saved'; message: string } | { event: 'stopped' }

export type Block = { table: string; start: number; count: number; columns: string[] }

/** Every request with its values and its answer. The app checks the values again in `electron/engineRequests.js`. */
export interface Requests {
  ping: [object, string]
  list_sheets: [{ file: string }, string[]]
  read_lines: [{ file: string; encoding: string }, string[]]
  preview_import: [{ file: string; choices: ImportChoices }, Preview]
  import_files: [{ files: { file: string; keep: 'copy' | 'link'; tables: ImportChoices[] }[] }, { added: string[]; project: Project }]
  check_sources: [object, Record<string, 'same' | 'changed' | 'missing' | 'not checked'>]
  read_rows: [Block, RowBlock]
  read_rejected: [{ table: string; start: number; count: number }, { column: string[]; file_row: number[]; text: string[]; reason: string[] }]
  /** The place of a row on the screen. Null if a filter hides it. */
  find_row: [{ table: string; row_id: number }, number | null]
  set_view: [{ table: string; sort: Sort | null; filter: Filter | null }, Changed]
  statistics: [Block, Statistics]
  column_statistics: [{ table: string; column: string }, Statistics]
  quick_look: [{ table: string; column: string }, QuickLook | null]
  set_cell: [{ table: string; row: number; column: string; text: string }, Changed]
  paste: [{ table: string; row: number; column: string; text: string }, Changed]
  clear_cells: [Block, Changed]
  fill: [Block & { from: number; from_count: number }, Changed]
  add_column: [{ table: string; name: string; kind: Kind; formula: string }, Changed]
  change_column: [{ table: string; column: string; changes: Partial<Pick<Column, 'name' | 'unit' | 'comment' | 'role' | 'decimals' | 'formula'>> }, Changed]
  remove_column: [{ table: string; column: string }, Changed]
  rename_table: [{ table: string; name: string }, Changed]
  /** Takes the settings, so a graph can be seen before it is in the project. An error says what to choose first. */
  draw_graph: [{ graph: GraphSettings }, Drawing]
  /** `groups` are the columns that can color points or name the columns of a graph. */
  suggest_graph: [{ table: string }, { graph: GraphSettings; groups: string[] }]
  /** The same choice of columns as each kind of graph. `graph` is null if that kind cannot work, and `why` says why. */
  graph_kinds: [{ graph: GraphSettings }, { kind: GraphKind; graph: GraphSettings | null; why: string; suggested: boolean }[]]
  add_graph: [{ name: string; graph: GraphSettings }, ChangedGraph]
  /** With `join`, this and the last change of the same graph are one step for undo. */
  change_graph: [{ graph: string; changes: GraphChanges; join: boolean }, ChangedGraph]
  remove_graph: [{ graph: string }, ChangedGraph]
  undo: [object, ChangedGraph & { table: string }]
  redo: [object, ChangedGraph & { table: string }]
}

type Answer<T> = { result: T } | { error: string; cancelled: boolean }
type Asks<T> = Promise<Answer<T>>

interface Bridge {
  system: string
  askEngine(operation: string, values: object, job: number): Asks<unknown>
  cancelJob(job: number): Asks<void>
  copyCells(values: Block): Asks<{ rows: number; columns: number }>
  chooseFiles(): Asks<ChosenFile[]>
  dropFiles(files: File[]): Asks<ChosenFile[]>
  recentProjects(): Asks<RecentProject[]>
  currentProject(): Asks<Project | null>
  defaultParent(): Asks<{ id: number; folder: string }>
  chooseParent(): Asks<{ id: number; folder: string } | null>
  freeProjectName(name: string): Asks<string>
  createProject(name: string, parent: number): Asks<Project>
  openProject(): Asks<Project | null>
  openRecent(id: string, recover?: boolean): Asks<Project>
  openExample(id: string): Asks<Project>
  findProject(id: string): Asks<Project | null>
  /** Null forgets all. No folder is ever deleted. */
  forgetProject(id: string | null): Asks<void>
  bringBackProjects(): Asks<void>
  closeProject(): Asks<void>
  showProjectFolder(): Asks<void>
  /** The same as Ctrl+V: the part with the focus gets a paste event. */
  pasteHere(): Asks<void>
  appearance(): Asks<Appearance>
  setAppearance(value: Appearance): Asks<void>
  onProgress(hear: (job: number, state: ImportProgress) => void): () => void
  onEngineEvent(hear: (news: EngineEvent) => void): () => void
}

declare global {
  interface Window {
    inkscope: Bridge
  }
}

/** A sentence that can be shown to the user. */
export class EngineProblem extends Error {
  readonly cancelled: boolean
  constructor(message: string, cancelled: boolean) {
    super(message)
    this.cancelled = cancelled
  }
}

function open<T>(answer: Answer<T>): T {
  if ('error' in answer) throw new EngineProblem(answer.error, answer.cancelled)
  return answer.result
}

type AppCall = Exclude<keyof Bridge, 'system' | 'askEngine' | 'cancelJob' | 'onProgress' | 'onEngineEvent'>
type Result<F> = F extends (...values: never[]) => Asks<infer T> ? T : never

/** Asks the app for something outside the engine: `await askApp('chooseFiles')`. */
export async function askApp<K extends AppCall>(name: K, ...values: Parameters<Bridge[K]>): Promise<Result<Bridge[K]>> {
  const call = window.inkscope[name] as (...values: unknown[]) => Asks<Result<Bridge[K]>>
  return open(await call(...values))
}

let nextJob = 1

/** Asks the engine. Abort the signal to stop a long job; the promise then fails with `cancelled`. */
export async function askEngine<K extends keyof Requests>(
  operation: K,
  values: Requests[K][0],
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (state: ImportProgress) => void } = {},
): Promise<Requests[K][1]> {
  if (signal?.aborted) throw new EngineProblem('Cancelled', true)
  const job = nextJob++
  const cancel = () => void window.inkscope.cancelJob(job)
  const stopListening = onProgress && window.inkscope.onProgress((other, state) => other === job && onProgress(state))
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    return open((await window.inkscope.askEngine(operation, values, job)) as Answer<Requests[K][1]>)
  } finally {
    signal?.removeEventListener('abort', cancel)
    stopListening?.()
  }
}
