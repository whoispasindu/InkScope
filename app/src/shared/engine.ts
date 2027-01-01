/** The only way from a screen to the app and the engine. See `electron/preload.cjs` for the same list on the other side. */
import type { FigureMarks } from './figure/pageLayout.ts'
import type { FoundPaper } from './manuscript/paperEngine.ts'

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
  /** Values that no calculation uses */
  excluded: number
  /** Another number after every change of its values, names or units */
  version: number
  columns: Column[]
  /** Null while all rows are shown in their own order */
  view: { rows: number; sort: Sort | null; filter: Filter | null } | null
}

export type GraphKind = 'line' | 'scatter' | 'both' | 'stacked' | 'column' | 'histogram' | 'box' | 'violin' | 'values'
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
  /** A second column with groups. Its groups stand side by side and have the colors. */
  second: string
  /** `mean` joins the rows with the same X. */
  same_x: 'each' | 'mean'
  /** Of stacked curves, in percent of the largest curve */
  offset: number
  /** 0 is automatic. */
  bins: number
  /** Pairs of curve keys. The area between the two curves is shaded. */
  bands: [string, string][]
  errors: { show: ErrorKind; band: boolean; cap: number; width: number }
  /** Of box and violin plots: how far the thin lines go, the width in percent, and what else is drawn */
  boxes: { reach: 'near' | 'all' | 'most'; width: number; mean: boolean; points: 'all' | 'outside' | 'none'; inside: 'box' | 'lines' | 'none' }
  /** Which pairs of a test have a mark. `chosen` holds the keys of both groups of each pair. */
  marks: { show: 'auto' | 'all' | 'clear' | 'chosen'; chosen: [string, string][]; text: 'stars' | 'p' }
  x_axis: AxisSettings
  y_axis: AxisSettings
  right_axis: AxisSettings
  connect: 'straight' | 'smooth' | 'step'
  grid: boolean
  legend: boolean
  /** Shows excluded points as open gray symbols with a cross. */
  excluded: boolean
  /** The IDs of analyses that add a line, a curve, the names of peaks or the marks of a test */
  fits: string[]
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
  [K in keyof Omit<Graph, 'id' | 'styles' | 'errors' | 'boxes' | 'marks' | 'x_axis' | 'y_axis' | 'right_axis' | 'page'>]?: Graph[K]
} & { [K in 'errors' | 'boxes' | 'marks' | 'x_axis' | 'y_axis' | 'right_axis' | 'page']?: Partial<Graph[K]> } & { styles?: Record<string, Partial<CurveStyle>> }

export interface PageStyle {
  font: GraphSettings['page']['font']
  /** In points */
  size: number
  letters: 'a' | 'A' | '(a)' | 'none'
  colors: 'own' | 'safe' | 'bw'
}

export type NamedStyle = PageStyle & { name: string }

/** What a panel can change on its page. The graph itself stays as it is. */
export type PanelChanges = Omit<GraphChanges, 'name' | 'table' | 'x' | 'ys' | 'right' | 'group' | 'second' | 'same_x' | 'offset' | 'bands' | 'page' | 'notes' | 'excluded' | 'fits'>

/** A page with several graphs, as it stands in a paper. Sizes in millimetres. */
export interface FigureSettings extends PageStyle {
  layout: 'two' | 'stack' | 'top' | 'three' | 'four' | 'six'
  width: number
  panel_height: number
  gap: number
  /** Lines up the axes of all panels. */
  align: boolean
  /** Panels one above the other with the same X axis show its numbers only once. */
  share_x: boolean
  /** Null lets InkScope write it. */
  caption: string | null
  /** Always six. The ones that do not fit the layout wait for a larger one. An empty panel has no graph. */
  panels: { graph: string; changes: PanelChanges }[]
}

export interface SavedFigure extends FigureSettings {
  id: string
  name: string
}

export type FigureChanges = Partial<FigureSettings & { name: string }>

/** One panel of a page as it is drawn: its place in millimetres, and its graph in the size and the style of the page */
export interface DrawnPanel {
  x: number
  y: number
  width: number
  height: number
  column: number
  row: number
  span: number
  letter: string
  /** Empty for an empty panel */
  graph: string
  name: string
  settings: GraphSettings | null
  drawing: Drawing | null
  /** Why there is no drawing */
  problem: string
  /** True if it looks different from its graph */
  changed: boolean
  /** The panel below has the same X axis and shows its numbers. */
  x_hidden: boolean
  x_above: boolean
}

/** A page, or a single graph as a page with one panel and no letter */
export interface DrawnFigure {
  id: string
  name: string
  width: number
  height: number
  font: PageStyle['font']
  size: number
  align: boolean
  can_share_x: boolean
  panels: DrawnPanel[]
}

export interface FinalFigure {
  /** A PNG picture as Base64 */
  picture: string
  /** In pixels */
  width: number
  height: number
  /** The font that Matplotlib found on this computer */
  font: string
  /** Texts that reach over the edge of the page */
  cut: string[]
  /** Letters that no font on this computer has */
  missing: string[]
}

export type FileKind = 'pdf' | 'svg' | 'png' | 'tiff' | 'csv'

/** The number of a folder that the user chose. 0 is the folder for figures in the project. */
export type FolderNumber = number

export interface FigureExport {
  folder: FolderNumber
  dpi: number
  transparent: boolean
  svg_text: boolean
  /** What to do with files that have the same name. `ask` saves nothing if there are some. */
  old: 'ask' | 'keep' | 'replace'
  figures: { figure: string; width: number; name: string; marks: FigureMarks; kinds: FileKind[] }[]
}

/** With `old files`, `names` are the ones that are in the folder already, and nothing was saved. */
export interface SavedFiles {
  state: 'saved' | 'old files' | 'no folder'
  names: string[]
}

export interface ExportProgress {
  done: number
  of: number
  /** The file that is made now */
  name: string
}

/** One group of a box or violin plot, or of a graph of every value */
export interface DrawnGroup {
  key: string
  name: string
  /** Its middle on the X axis, and half of its width there */
  at: number
  half: number
  count: number
  /** True if only the values and the median are drawn, without a box */
  single: boolean
  /** `low` and `high` are the ends of the thin lines. */
  box: { low: number; q1: number; median: number; q3: number; high: number; mean: number }
  /** How wide the violin is at each Y, from 0 to 1 */
  violin: { x: number[]; y: number[] } | null
}

/** One curve, one color of a graph of groups, or the bars of a histogram, ready to draw */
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
  /** Points that no calculation uses */
  excluded: ExcludedPoint[]
  /** Only in box and violin plots and in graphs of every value */
  groups: DrawnGroup[]
}

export interface ExcludedPoint {
  /** The row ID */
  row: number
  x: number
  y: number
  reason: string
  /** Where a value of this row is excluded. These are the cells to put back. */
  columns: string[]
}

/** What a saved analysis adds to a curve of a graph: a line, a fitted or a new curve, or the names of its peaks. */
export type FittedLine = {
  analysis: string
  /** The key of the curve */
  curve: string
  /** No points if there are only names */
  x: number[]
  y: number[]
  dash: 'solid' | 'dashed'
  /** It has the first of these that the curve does not have. Without any, it has the color of the curve. */
  colors: string[]
  parameters: FittedParameter[]
  labels: PeakLabel[]
  settings: AnalysisSettings
} & ({ kind: 'line'; numbers: LineNumbers } | { kind: 'curve'; numbers: CurveNumbers } | { kind: 'peaks'; numbers: PeaksNumbers } | { kind: 'smooth'; numbers: { count: number } })

/** The position of a peak, which stands beside it in a graph */
export interface PeakLabel {
  x: number
  y: number
  value: number
  /** For a peak that points down */
  below: boolean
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
  fits: FittedLine[]
  marks: DrawnMarks | null
}

/** The pairs of the test in a report. `engine/inkscope/graph_marks.py` makes them. */
export interface DrawnMarks {
  analysis: string
  settings: AnalysisSettings
  correction: Correction
  /** Why there are no marks. Empty if all is well. */
  problem: string
  /** Places on the X axis are null for a group that is not shown. `level` is the row of the mark from 0, or null without one. */
  pairs: { first: string; second: string; name: string; p: number; mark: string; from: number | null; to: number | null; level: number | null }[]
  /** The largest value below the marks */
  top: number | null
}

export type AnalysisKind = 'statistics' | 'line' | 'area' | 'highest' | 'curve' | 'peaks' | 'smooth' | 'compare'

/** What the user chose for one parameter of a curve. Null is chosen by InkScope. */
export interface ParameterSettings {
  name: string
  start: number | null
  low: number | null
  high: number | null
  fixed: boolean
}

/** Of a curve fit. `engine/inkscope/fit_settings.py` explains each part. */
export interface CurveSettings {
  function: 'gaussian' | 'lorentzian' | 'decay' | 'rise' | 'power' | 'polynomial' | 'own'
  /** Of the polynomial */
  order: number
  equation: string
  /** 1 / Y for counts, and 1 / Y² for relative errors */
  weights: 'same' | 'counts' | 'relative'
  parameters: ParameterSettings[]
}

/** A place on one curve that the user clicked. `curve` is the key of the dataset. */
export interface CurvePlace {
  curve: string
  x: number
}

/** Of peaks, and of a smooth curve */
export interface SignalSettings {
  /** `polynomial` is the method of Savitzky and Golay. */
  smoothing: 'none' | 'polynomial' | 'mean'
  /** How many points smooth one point. Always odd. */
  width: number
  order: number
  baseline: 'none' | 'auto' | 'ends' | 'points'
  stiffness: number
  knots: (CurvePlace & { y: number })[]
  direction: 'up' | 'down'
  /** How far a peak must stand out, in percent of the strongest one */
  least: number
  /** The smallest distance of two peaks. Null is chosen by InkScope. */
  apart: number | null
  shape: 'none' | 'gaussian' | 'lorentzian'
  added: CurvePlace[]
  removed: CurvePlace[]
}

export type GroupQuestion = 'one' | 'two' | 'pairs' | 'many' | 'again' | 'factors'
export type GroupTest = 'one_t' | 'signed_rank' | 'welch_t' | 'student_t' | 'mann_whitney' | 'paired_t' | 'welch_anova' | 'anova' | 'kruskal' | 'friedman' | 'two_way'
export type Correction = 'tukey' | 'games_howell' | 'holm' | 'bonferroni' | 'bh' | 'none'
/** Which means of two factors are compared */
export type CellPairs = 'second_in_first' | 'first_in_second' | 'first' | 'second'

/** Of a comparison of groups. `engine/inkscope/compare_settings.py` explains each part. */
export interface CompareSettings {
  question: GroupQuestion
  /** Empty until the user has chosen */
  test: GroupTest | ''
  /** The keys of the groups to compare. Empty uses all. */
  groups: string[]
  number: number
  /** The column of the second factor */
  second: string
  side: 'two' | 'less' | 'greater'
  squares: number
  pairs: 'all' | 'control' | 'none'
  control: string
  cells: CellPairs
  correction: Correction
}

/** All settings of an analysis. `engine/inkscope/analysis_records.py` explains each part. */
export interface AnalysisSettings {
  kind: AnalysisKind
  table: string
  ys: string[]
  /** Empty takes the nearest X column on the left of each Y column. */
  x: string
  group: string
  range: 'all' | 'x' | 'rows'
  /** Of the range: X, or a row number. Dates are microseconds since 1970. */
  start: number
  end: number
  /** 100 % of X counts as 1. */
  percent: boolean
  /** What an area does at a missing point */
  gap: 'stop' | 'join'
  /** Only for what the user sees. -1 is automatic. */
  decimals: number
  curve: CurveSettings
  signal: SignalSettings
  compare: CompareSettings
}

export interface Analysis extends AnalysisSettings {
  id: string
  name: string
}

export type AnalysisChanges = Partial<Omit<Analysis, 'id' | 'table' | 'curve' | 'signal' | 'compare'>> & { curve?: Partial<CurveSettings>; signal?: Partial<SignalSettings>; compare?: Partial<CompareSettings> }

/** A long curve comes with fewer points, but with every peak. */
export interface Points {
  x: number[]
  y: number[]
  /** Row IDs */
  row: number[]
}

export interface StatisticsNumbers {
  count: number
  mean: number
  sd: number | null
  variance: number | null
  se: number | null
  ci95: number | null
  min: number
  q1: number | null
  median: number | null
  q3: number | null
  max: number
}

export interface LineNumbers {
  count: number
  slope: number
  slope_se: number
  slope_ci95: number
  intercept: number
  intercept_se: number
  intercept_ci95: number
  residual_sd: number
  /** Null if all Y are the same */
  r2: number | null
  adjusted_r2: number | null
  x_low: number
  x_high: number
}

export interface AreaNumbers {
  count: number
  area: number
  x_from: number
  x_to: number
  /** X falls from row to row. */
  falls: boolean
  /** Missing places that the curve goes across */
  joined: number
}

export interface HighestNumbers {
  count: number
  y: number
  x: number
  row: number
  /** How many points have this value */
  same: number
  /** The points beside it. Null at an end of the curve. */
  before: number | null
  after: number | null
}

/** `limit`: it stopped at a limit of the user. `calculated`: from the other parameters, such as the area of a peak. `none`: there is no result. */
export interface FittedParameter {
  name: string
  unit: string
  value: number | null
  se: number | null
  ci95: number | null
  /** Where the search began, and where it would begin without the choice of the user. Null for a calculated one. */
  start: number | null
  automatic: number | null
  state: 'found' | 'fixed' | 'limit' | 'calculated' | 'none'
}

export interface CurveNumbers {
  count: number
  residual_sd: number
  r2: number | null
  adjusted_r2: number | null
  steps: number
  x_low: number
  x_high: number
}

/** Points without rows, for drawing */
export type DrawnPoints = Omit<Points, 'row'>

export interface CurveDetails {
  parameters: FittedParameter[]
  curve: DrawnPoints | null
  /** The curve with the starting values */
  start: DrawnPoints | null
  residuals: Points | null
  warnings: string[]
  equation_problem: string
}

export interface PeaksNumbers {
  count: number
  peaks: number
  highest_x: number
  highest: number
  area: number
  /** What smoothing took away, as a standard deviation. Null without smoothing. */
  noise: number | null
  /** Null if the peaks are not fitted */
  r2: number | null
  residual_sd: number | null
}

export interface FoundPeak {
  row: number
  /** Its highest measured point */
  at: number
  top: number
  /** The part that belongs to it */
  from_x: number
  to_x: number
  /** Measured or fitted. The width is null if the peak overlaps another one above half of its height. */
  x: number
  height: number
  width: number | null
  area: number
  /** In percent of all areas */
  share: number | null
  /** Only for fitted peaks */
  errors: { x: number | null; height: number | null; width: number | null; area: number | null } | null
  /** False if only the user sees a peak here */
  found: boolean
  /** The X that the user clicked */
  added: number | null
}

export interface SignalDetails {
  smooth: DrawnPoints | null
  baseline: DrawnPoints | null
  new: DrawnPoints
  /** A first baseline for the user to change */
  knots: { x: number; y: number }[]
  warnings: string[]
}

export interface PeaksDetails extends SignalDetails {
  /** The distance of two peaks that was used */
  apart: number
  peaks: FoundPeak[]
  fit: { measured: DrawnPoints; sum: DrawnPoints; each: DrawnPoints[]; residuals: Points; steps: number } | null
  fit_problem: string
}

export interface SmoothNumbers {
  count: number
  raw_highest: number
  raw_lowest: number
  highest: number
  lowest: number
  noise: number | null
  /** How much lower smoothing makes the highest point, in percent */
  lost: number
  baseline_low: number | null
  baseline_high: number | null
}

interface DatasetParts {
  /** The ID of the Y column, or `=` and the name of a group */
  key: string
  name: string
  letter: string
  y: string
  /** Empty if there is no X column */
  x: string
  units: { x: string; y: string; slope: string; area: string }
  x_name: string
  x_kind: Kind
  y_name: string
  /** Why there are no numbers. Empty if there are. */
  problem: string
  /** Rows of the range without a value */
  missing: number
  excluded: ExcludedPoint[]
  /** For statistics, X is the number of the row. */
  points: Points
  outside: Points
}

export type StatisticsDataset = DatasetParts & { numbers: StatisticsNumbers | null; more: null }
export type LineDataset = DatasetParts & { numbers: LineNumbers | null; more: { residuals: Points } | null }
export type AreaDataset = DatasetParts & {
  numbers: AreaNumbers | null
  /** `steps` holds only the first 400. */
  more: { steps: { row: number; x_from: number; x_to: number; area: number; total: number }[]; total: Points } | null
}
export type HighestDataset = DatasetParts & { numbers: HighestNumbers | null; more: null }
/** The details of a curve can be there without numbers, so the user sees what to change. */
export type CurveDataset = DatasetParts & { numbers: CurveNumbers | null; more: CurveDetails | null }
export type PeaksDataset = DatasetParts & { numbers: PeaksNumbers | null; more: PeaksDetails | null }
export type SmoothDataset = DatasetParts & { numbers: SmoothNumbers | null; more: SignalDetails | null }
/** One group of a comparison */
export type GroupDataset = DatasetParts & { numbers: StatisticsNumbers | null; more: { box: Box; violin: DrawnPoints } | null }
export type Dataset = StatisticsDataset | LineDataset | AreaDataset | HighestDataset | CurveDataset | PeaksDataset | SmoothDataset | GroupDataset

/** The middle half of the values with the median, and where the thin lines end */
export interface Box {
  low: number
  q1: number
  median: number
  q3: number
  high: number
  mean: number
}

/** What a test found. A part that the test does not have is null. */
export interface TestNumbers {
  /** t, U, V, F, H or Q */
  value: number
  p: number
  effect: number
  df: number | null
  df2: number | null
  difference: number | null
  low: number | null
  high: number | null
  /** False if p of a rank test comes from the normal approximation */
  exact: boolean | null
  /** Differences of exactly zero */
  zeros: number
}

/** One row of a table of variance */
export interface VarianceTerm {
  name: 'groups' | 'first' | 'second' | 'both' | 'rest'
  squares: number
  df: number
  mean_square: number
  f: number | null
  p: number | null
  effect: number | null
}

export interface GroupPair {
  /** The places of the two groups. Null for a mean over several of them */
  first: number | null
  second: number | null
  name: string
  difference: number
  p: number
  effect: number
  low: number | null
  high: number | null
  z: number | null
  /** Stars, or “n.s.” */
  mark: string
  /** The row of its mark above the picture, from 0. Null without a mark */
  level: number | null
}

/** `engine/inkscope/compare_report.py` makes it. */
export interface CompareReport {
  /** Why there is no test. Empty if there is nothing wrong. */
  problem: string
  /** Every group that could be compared */
  all: { key: string; name: string }[]
  /** The names of the groups of two factors */
  levels: [string[], string[]]
  /** Where each dataset stands in the picture */
  at: number[]
  /** Rows with only a part of what the comparison needs */
  left_out: number
  /** The test of Shapiro and Wilk. Null where it cannot be used. */
  normal: { name: string; count: number; w: number | null; p: number | null }[]
  /** The test of Brown and Forsythe, with the smallest and largest SD */
  spread: { f: number | null; p: number | null; low: number; high: number; ratio: number | null } | null
  /** For the Q–Q plot, in standard deviations */
  places: (Points & { name: string })[]
  test: TestNumbers | null
  terms: VarianceTerm[]
  pairs: GroupPair[]
  correction: Correction
  corrections: Correction[]
  /** Of at least one false find without a correction */
  chance: number
}

export interface CompareResult {
  kind: 'compare'
  datasets: GroupDataset[]
  compare: CompareReport
}

export type AnalysisResult =
  | { kind: 'statistics'; datasets: StatisticsDataset[] }
  | { kind: 'line'; datasets: LineDataset[] }
  | { kind: 'area'; datasets: AreaDataset[] }
  | { kind: 'highest'; datasets: HighestDataset[] }
  | { kind: 'curve'; datasets: CurveDataset[] }
  | { kind: 'peaks'; datasets: PeaksDataset[] }
  | { kind: 'smooth'; datasets: SmoothDataset[] }
  | CompareResult

/** `row` is a row ID. */
export interface CellPlace {
  row: number
  column: string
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
  figures: SavedFigure[]
  analyses: Analysis[]
  /** `figures` are the IDs of the linked graphs and pages. `problem` says why the list of linked numbers cannot be read. */
  paper: { linked: boolean; problem: string; numbers: number; figures: string[] }
  /** The references. `stamp` is another number after every change, and `items` does not count the Trash. */
  library: { stamp: number; items: number }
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
  /** Cells that no calculation uses: the position in this block, the column, and the reason */
  excluded: { row: number; column: string; reason: string }[]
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

export type ChangedFigure = Changed & {
  /** The ID of the page that changed, or empty */
  figure: string
}

export type ChangedAnalysis = Changed & {
  /** The ID of the analysis that changed, or empty */
  analysis: string
}

type WentBack = ChangedGraph & ChangedFigure & ChangedAnalysis & { table: string }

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
  change_graph: [{ graph: string; changes: GraphChanges }, ChangedGraph]
  remove_graph: [{ graph: string }, ChangedGraph]
  /** What to change in the style of each curve to get one of the sets of colors */
  color_curves: [{ graph: GraphSettings; colors: 'safe' | 'bw' }, Record<string, Partial<CurveStyle>>]
  add_figure: [{ name: string; changes: Partial<FigureSettings> }, ChangedFigure]
  change_figure: [{ figure: string; changes: FigureChanges }, ChangedFigure]
  /** Null forgets all changes of the panel, so it looks like its graph again. */
  change_panel: [{ figure: string; place: number; changes: PanelChanges | null }, ChangedFigure]
  remove_figure: [{ figure: string }, ChangedFigure]
  /** `figure` is the ID of a page or of a graph. A width of 0 takes the one it was made with. */
  draw_figure: [{ figure: string; width: number }, DrawnFigure]
  final_figure: [{ figure: string; width: number; marks: FigureMarks; dpi: number; transparent: boolean }, FinalFigure]
  /** A new reason replaces the old one. */
  exclude_values: [{ table: string; cells: CellPlace[]; reason: string }, Changed]
  put_back_values: [{ table: string; cells: CellPlace[] }, Changed]
  /** `without` leaves out more cells, only for this answer. */
  run_analysis: [{ analysis: AnalysisSettings; without?: CellPlace[] }, AnalysisResult]
  /** The same settings for another sheet. The notes say what is different there. */
  move_analysis: [{ analysis: AnalysisSettings; table: string }, { analysis: AnalysisSettings; notes: string[] }]
  add_analysis: [{ name: string; analysis: AnalysisSettings }, ChangedAnalysis]
  change_analysis: [{ analysis: string; changes: AnalysisChanges }, ChangedAnalysis]
  remove_analysis: [{ analysis: string }, ChangedAnalysis]
  /** Excludes all points of one dataset inside the range. */
  exclude_points: [{ analysis: AnalysisSettings; key: string; reason: string }, ChangedAnalysis]
  /** The graphs that have a curve of this fit, and the settings for a new one */
  graphs_for_line: [{ analysis: string }, { graphs: { id: string; name: string; shown: boolean }[]; new: GraphSettings }]
  sheet_from_results: [{ analysis: string }, { table: string; project: Project }]
  /** Both also change the text of the paper back, if the step changed it. The note says if that was not possible. */
  undo: [object, WentBack]
  redo: [object, WentBack]
}

/** What goes in a locked copy: everything, or only what another person needs */
export type CopyWay = 'all' | 'share'
export interface CopyProgress {
  step: 'pack' | 'lock' | 'check'
  done: number
}
export interface LockedCopy {
  name: string
  folder: string
  size: number
}
/** A locked copy that the user chose. Only its password shows what is inside. */
export interface FoundCopy {
  id: string
  name: string
  size: number
  changed: string
  /** The folder that it is in */
  place: string
}

type Answer<T> = { result: T } | { error: string; cancelled: boolean; reason?: string }
type Asks<T> = Promise<Answer<T>>

interface Bridge {
  system: string
  askEngine(operation: string, values: object, job: number): Asks<unknown>
  cancelJob(job: number): Asks<void>
  copyCells(values: Block): Asks<{ rows: number; columns: number }>
  copyResults(values: { analysis: string }): Asks<{ rows: number; columns: number }>
  copyText(words: string): Asks<void>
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
  /** Shows the window for choosing a folder for figures. */
  chooseExportFolder(): Asks<{ id: FolderNumber; folder: string } | null>
  /** Which of these files are in the folder. `found` is false if the folder is gone. */
  lookForFiles(values: { folder: FolderNumber; names: string[] }): Asks<{ found: boolean; there: string[] }>
  saveFigures(values: FigureExport, job: number): Asks<SavedFiles>
  /** Shows the window for a file name, then saves the rows as they are shown. Null if the user cancels. */
  saveSheet(values: { table: string; name: string }, job: number): Asks<{ file: string; rows: number; hidden: number } | null>
  /** The same for the results of an analysis, with one line for each dataset */
  saveResults(values: { analysis: string; name: string }): Asks<{ file: string; rows: number } | null>
  showExportFolder(folder: FolderNumber): Asks<void>
  askPaper(operation: string, values: object, job: number): Asks<unknown>
  /** Both show a window of the computer and say what is in the chosen folder or file. Null if the user cancels. */
  choosePaperFolder(): Asks<FoundPaper | null>
  choosePaperZip(): Asks<FoundPaper | null>
  /** `changed` are the text files that are new or different in a newer ZIP file. */
  linkPaper(values: { source: FoundPaper['source']; folder: number; main: string }): Asks<Changed & { changed: string[] }>
  /** Writes the folder `generated` into a folder that the user chooses. */
  savePaperFiles(): Asks<{ files: number; folder: string } | null>
  /** Opens a text file of the paper, or the folder `generated`, in the program of the computer. */
  openPaperFile(name: string): Asks<void>
  compilePaper(values: { download: boolean }, job: number): Asks<unknown>
  /** The PDF of the last good compile, and when it was made. Null if there is none. */
  lastPaperPdf(): Asks<{ pdf: Uint8Array; at: string } | null>
  /** Shows the window for a file name and copies the last PDF there. Answers with the name, or null if the user cancels. */
  savePaperPdf(): Asks<string | null>
  askSubmission(operation: string, values: object): Asks<unknown>
  checkSubmission(values: { by_author: boolean }, job: number): Asks<unknown>
  /** The PDF that the ready ZIP made. Null if it is not there. */
  submissionPdf(): Asks<{ pdf: Uint8Array; at: string } | null>
  /** Shows the window for a file name, then saves exactly the ZIP that was checked. Null if the user cancels. */
  saveSubmission(values: { ready: boolean; name: string }): Asks<{ name: string; folder: string } | null>
  /** Shows a window of the computer, and copies the chosen picture into the paper in the place of this one. Null if the user cancels. */
  chooseSubmissionPicture(place: { file: string; line: number; name: string }): Asks<(Changed & { name: string }) | null>
  askLibrary(operation: string, values: object, job: number): Asks<unknown>
  /** Shows a window of the computer. Null if the user cancels. */
  chooseReferences(): Asks<ChosenFile | null>
  /** The .bib file that was imported before under this name. Null if it is not on this computer. */
  lastReferences(name: string): Asks<ChosenFile | null>
  /** Shows the window for a file name, then saves these items for another program. Null if the user cancels. */
  saveReferences(values: { items: string[] }): Asks<{ items: number; file: string } | null>
  /** Asks the user first, and then shows the page of a source in the browser. */
  openDoi(doi: string): Asks<void>
  /** About how large each copy gets, in bytes */
  lockedCopySizes(): Asks<Record<CopyWay, number>>
  /** Shows the window for a file name, then makes the copy. Null if the user cancels. */
  makeLockedCopy(values: { way: CopyWay; password: string }, job: number): Asks<LockedCopy | null>
  /** Shows the last copy in its folder. */
  showLockedCopy(): Asks<void>
  chooseLockedCopy(): Asks<FoundCopy | null>
  /** The folder that the project gets, in the folder with this number */
  lockedCopyPlace(file: string, parent: number): Asks<string>
  openLockedCopy(values: { file: string; password: string; parent: number }, job: number): Asks<Project>
  savedStyles(): Asks<NamedStyle[]>
  /** Both answer with the new list. */
  saveStyle(style: NamedStyle): Asks<NamedStyle[]>
  removeStyle(name: string): Asks<NamedStyle[]>
  /** The same as Ctrl+V: the part with the focus gets a paste event. */
  pasteHere(): Asks<void>
  /** The answer to `onLeaving`: what happened to the text of the paper. */
  hasLeft(outcome: 'saved' | 'kept' | 'lost'): Asks<void>
  appearance(): Asks<Appearance>
  setAppearance(value: Appearance): Asks<void>
  showLicences(): Asks<void>
  onProgress(hear: (job: number, state: never) => void): () => void
  onEngineEvent(hear: (news: EngineEvent) => void): () => void
  /** The window is going to close, and waits for `hasLeft`. */
  onLeaving(hear: () => void): () => void
}

declare global {
  interface Window {
    inkscope: Bridge
  }
}

/** A sentence that can be shown to the user. */
export class EngineProblem extends Error {
  readonly cancelled: boolean
  /** One word for mistakes that a screen handles itself, such as “password” */
  readonly reason: string
  constructor(message: string, cancelled: boolean, reason = '') {
    super(message)
    this.cancelled = cancelled
    this.reason = reason
  }
}

function open<T>(answer: Answer<T>): T {
  if ('error' in answer) throw new EngineProblem(answer.error, answer.cancelled, answer.reason)
  return answer.result
}

type AppCall = Exclude<keyof Bridge, 'system' | 'askEngine' | 'askPaper' | 'askLibrary' | 'checkSubmission' | 'compilePaper' | 'cancelJob' | 'saveFigures' | 'saveSheet' | 'makeLockedCopy' | 'openLockedCopy' | 'onProgress' | 'onEngineEvent'>
type Result<F> = F extends (...values: never[]) => Asks<infer T> ? T : never

/** Asks the app for something outside the engine: `await askApp('chooseFiles')`. */
export async function askApp<K extends AppCall>(name: K, ...values: Parameters<Bridge[K]>): Promise<Result<Bridge[K]>> {
  const call = window.inkscope[name] as (...values: unknown[]) => Asks<Result<Bridge[K]>>
  return open(await call(...values))
}

let nextJob = 1

interface Follow<P> {
  signal?: AbortSignal
  onProgress?: (state: P) => void
}

/** Runs a job under its own number, so it can be followed and stopped. */
export async function runJob<T, P>(start: (job: number) => Asks<unknown>, { signal, onProgress }: Follow<P>): Promise<T> {
  if (signal?.aborted) throw new EngineProblem('Cancelled', true)
  const job = nextJob++
  const cancel = () => void window.inkscope.cancelJob(job)
  const stopListening = onProgress && window.inkscope.onProgress((other, state) => other === job && onProgress(state))
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    return open((await start(job)) as Answer<T>)
  } finally {
    signal?.removeEventListener('abort', cancel)
    stopListening?.()
  }
}

/** Asks the engine. Abort the signal to stop a long job; the promise then fails with `cancelled`. */
export const askEngine = <K extends keyof Requests>(operation: K, values: Requests[K][0], follow: Follow<ImportProgress> = {}) =>
  runJob<Requests[K][1], ImportProgress>((job) => window.inkscope.askEngine(operation, values, job), follow)

export const saveFigures = (values: FigureExport, follow: Follow<ExportProgress>) => runJob<SavedFiles, ExportProgress>((job) => window.inkscope.saveFigures(values, job), follow)

export const saveSheet = (values: { table: string; name: string }, follow: Follow<{ done: number }> = {}) =>
  runJob<Result<Bridge['saveSheet']>, { done: number }>((job) => window.inkscope.saveSheet(values, job), follow)

export const makeLockedCopy = (values: { way: CopyWay; password: string }, follow: Follow<CopyProgress>) =>
  runJob<LockedCopy | null, CopyProgress>((job) => window.inkscope.makeLockedCopy(values, job), follow)

export const openLockedCopy = (values: { file: string; password: string; parent: number }, follow: Follow<{ done: number }>) =>
  runJob<Project, { done: number }>((job) => window.inkscope.openLockedCopy(values, job), follow)
