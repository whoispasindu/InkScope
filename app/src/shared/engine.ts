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
  undo: [object, Changed & { table: string }]
  redo: [object, Changed & { table: string }]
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
