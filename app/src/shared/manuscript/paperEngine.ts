import { runJob, type Changed } from '../engine.ts'
import type { FigureMarks } from '../figure/pageLayout.ts'

/** A part of a passage: words, or the name of a linked number */
export type Piece = { text: string; name?: undefined } | { name: string; text?: undefined }

export interface FilePlace {
  file: string
  line: number
}

/** A sentence, caption, heading or table row with linked numbers */
export type Place = FilePlace & {
  key: string
  kind: 'Sentence' | 'Caption' | 'Heading' | 'Table row'
  pieces: Piece[]
  /** The IDs of the p values that say something else now, so the words may be wrong */
  read_again: string[]
}

export interface NumberText {
  text: string
  /** “+1.0”, or empty if both texts cannot be compared */
  difference: string
}

export interface PaperNumber {
  id: string
  name: string
  /** What it is, such as “Mean, batch A” */
  what: string
  /** The ID of the report */
  report: string
  decimals: number
  digits: string
  unit: string
  is_p: boolean
  is_whole: boolean
  /** In the paper. Empty if it is not there yet */
  old: string
  /** In the data. Empty if the report does not give it any more; `problem` says why */
  now: string
  causes: string[]
  problem: string
  /** What the paper gets after an approval of its sheet, of its decimals, or of both */
  after: { data: NumberText; decimals: NumberText; both: NumberText }
  /** The number with 0, 1, 2 and more decimals */
  texts: string[]
  /** How many passages use it */
  places: number
}

export interface PaperFigure {
  id: string
  /** Of its file, without “.pdf” */
  name: string
  /** The ID of the graph or the page */
  figure: string
  /** The picture in the paper, for `paper_picture`. Empty if it is not there yet */
  file: string
  causes: string[]
  problem: string
  places: FilePlace[]
}

/** What waits: the changes of one sheet, or other decimals */
export interface Cause {
  /** The ID of the sheet, or “decimals” */
  id: string
  name: string
  /** The first changed cells. `row` is a row ID. */
  cells: { place: string; old: string; new: string; row: number; column: string }[]
  more: number
  notes: string[]
  /** The IDs of the links that change */
  numbers: string[]
  figures: string[]
}

export interface PaperVersion {
  number: number
  saved: string
  note: string
  /** The version that it brought back, or 0 */
  back_to: number
  numbers_changed: number
  figures_changed: number
  /** The text of each number, and the picture of each figure, by the ID of its link */
  numbers: Record<string, string>
  figures: Record<string, string>
}

/** `engine/inkscope/paper_review.py` makes it. */
export interface PaperReview {
  version: number
  numbers: PaperNumber[]
  figures: PaperFigure[]
  causes: Cause[]
  /** Tests whose p crossed 0.05. `sure` is true if it is below now. */
  tests: { link: string; cause: string; old: string; now: string; sure: boolean }[]
  places: Place[]
  /** Numbers in the text that look like a linked one but are typed by hand */
  typed: (FilePlace & { number: string; words: string; link: string })[]
  /** Names in the text whose link was removed */
  unknown: (FilePlace & { name: string })[]
  versions: PaperVersion[]
  file_text: string
  /** Names that LaTeX or the paper already uses */
  taken: string[]
  /** Files in `generated` that someone else changed */
  changed_files: { file: string; lines: { name: string; ours: string; theirs: string }[] }[]
  missing_files: string[]
  /** An approval counts only for exactly this */
  seen: string
}

export interface Paper {
  source: 'folder' | 'copy'
  main: string
  zip_name: string
  /** Why the text of the paper cannot be read, or empty */
  problem: string
  title: string
  files: string[]
  /** Where the paper loads the numbers, or null */
  loads: FilePlace | null
  review: PaperReview
}

/** What is in a folder or a ZIP file that the user chose */
export interface FoundPaper {
  source: 'folder' | 'copy'
  /** The number of the folder, or 0 */
  id: number
  /** The folder or the ZIP file, to show it */
  folder: string
  files: string[]
  /** The files that a paper can start with. `loads` is true if it has the line for the numbers. */
  mains: { name: string; loads: boolean }[]
}

/** One number of a report that can be linked */
export interface PaperResult {
  key: string
  name: string
  unit: string
  digits: string
  decimals: number
  texts: string[]
  is_p: boolean
  is_whole: boolean
  /** The name of its link, or empty */
  linked: string
  /** A good name that is still free */
  short: string
}

/** Every request with its values and its answer. The app checks the values again in `electron/engineRequests.js`, and adds the folder. */
export interface PaperRequests {
  paper: [object, Paper | { source: '' }]
  paper_results: [{ report: string }, { problem: string; results: PaperResult[] }]
  /** `name` is the name of its file in the paper. */
  draw_paper_figure: [{ figure: string; marks: FigureMarks }, { file: string; name: string; picture: string }]
  paper_picture: [{ file: string }, { picture: string }]
  /** `waits` is true if it goes into the paper with the next approval. */
  link_number: [{ report: string; result: string; name: string; decimals: number }, Changed & { link: string; waits: boolean }]
  link_figure: [{ figure: string; file: string }, Changed & { link: string; name: string; waits: boolean }]
  change_number_link: [{ link: string; name?: string; decimals?: number }, Changed]
  remove_link: [{ link: string }, Changed]
  approve_paper: [{ causes: string[]; note: string; read: string[]; figures: { link: string; file: string }[]; seen: string }, Changed & { version: number }]
  go_back_in_paper: [{ version: number }, Changed & { version: number }]
  /** Writes the files of InkScope again. `kept` are the new names of the changed ones. */
  use_own_files: [object, Changed & { kept: string[] }]
  write_paper_files: [object, Changed]
  unlink_paper: [object, Changed]
}

/** Requests that change the paper and answer with the new project */
export type PaperChange = { [K in keyof PaperRequests]: PaperRequests[K][1] extends Changed ? K : never }[keyof PaperRequests]

/** Asks the engine about the paper. Abort the signal to stop it. */
export const askPaper = <K extends keyof PaperRequests>(operation: K, values: PaperRequests[K][0], signal?: AbortSignal) =>
  runJob<PaperRequests[K][1], never>((job) => window.inkscope.askPaper(operation, values, job), { signal })
