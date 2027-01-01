/** The requests of the view “Submission”. The app checks them again in `electron/submissionRequests.js`. */
import { askApp, runJob, type Changed } from '../../shared/engine.ts'
import type { CompiledPaper, FilePlace } from '../../shared/manuscript/paperEngine.ts'

export const CHECKS = ['files', 'numbers', 'cite', 'private', 'words', 'build'] as const
export type CheckName = (typeof CHECKS)[number]

/** A name in the text that leads to a file */
export type NamePlace = FilePlace & { name: string }
/** The text of the same line, on both sides of the name or the key */
interface Around {
  before: string
  after: string
}

/** What a check found. With `ask` it is a question, and every other one must be repaired. `engine/inkscope/submission_checks.py` makes them. */
export type Finding = { check: CheckName; ask: boolean; stamp?: string } & (
  | { kind: 'name'; name: string }
  | (NamePlace & Around & { kind: 'case'; real: string })
  | (NamePlace & Around & { kind: 'outside' | 'missing'; picture: boolean })
  | { kind: 'edited' | 'unwritten'; files: string[] }
  | (NamePlace & { kind: 'gone' })
  | (FilePlace & { kind: 'older'; version: number; numbers: { what: string; old: string; new: string; unit: string }[]; figures: string[] })
  | { kind: 'broken'; name: string; why: string }
  | (FilePlace & Around & { kind: 'absent' | 'typo' | 'lost'; key: string; places: number; references: string; meant: string | null })
  | (FilePlace & { kind: 'twice'; key: string; first: number })
  | { kind: 'fields'; file: string; count: number; lines: { line: number; field: string; value: string; has_folder: boolean }[] }
  | (FilePlace & { kind: 'folder'; count: number; words: string })
  | { kind: 'comments' | 'drafts'; count: number; places: (FilePlace & { words: string })[]; stamp: string }
  | { kind: 'unknown'; names: string[]; count: number; stamp: string }
  /** From LaTeX. `package` is its name if only this is missing on the computer. */
  | { kind: 'mistake'; title: string; help: string; raw: string; place: FilePlace | null; package: string }
)

export interface SubmissionAnswers {
  /** Files that the paper does not use, but that go into the ZIP */
  put_in: string[]
  private_out: boolean
  comments_out: boolean
  /** The stamps of the questions that the author answered with “Keep them” */
  kept: string[]
}

export interface ReadyZip {
  at: string
  name: string
  size: number
  fingerprint: string
  /** Of its PDF. 0 if it is not known */
  pages: number
  references: '' | 'bibtex' | 'biblatex' | 'text'
  version: number
  version_at: string
  files: number
  /** The finished list of references, which only the ZIP has */
  list: { name: string; size: number } | null
  /** The first thing that is different in the paper now. Without a file, it is a linked number. */
  changed: { file: string; at: string; is_text: boolean } | null
}

export interface EarlierCheck {
  at: string
  result: 'ready' | 'raw' | 'found'
  problems: number
  questions: number
  /** The file name under which it was saved, or empty */
  saved: string
  fingerprint: string
}

export interface SubmissionAbout {
  /** A file name for the ZIP of now */
  name: string
  /** Another one after each change of a file in the ZIP */
  stamp: string
  answers: SubmissionAnswers
  inside: { name: string; size: number }[]
  bad_names: string[]
  outside: { name: string; put_in: boolean }[]
  more_outside: number
  ready: ReadyZip | null
  /** The newest first */
  checks: EarlierCheck[]
}

/** What LaTeX said if the ZIP gave no PDF */
export type FailedBuild = Pick<CompiledPaper, 'log' | 'said' | 'late'>

export interface SubmissionRequests {
  submission: [object, SubmissionAbout]
  decide_submission: [{ answers: SubmissionAnswers }, SubmissionAbout]
  note_submission: [{ raw: boolean }, SubmissionAbout]
  /** One text in the ready ZIP, and how it is now */
  submission_change: [{ file: string }, { old: string; new: string }]
  correct_file_name: [NamePlace, Changed & { name: string }]
  copy_picture_in: [NamePlace, Changed & { name: string }]
}

export const askSubmission = <K extends keyof SubmissionRequests>(operation: K, values: SubmissionRequests[K][0]) => askApp('askSubmission', operation, values) as Promise<SubmissionRequests[K][1]>

/** Makes the ZIP and looks for problems. Without any, the ZIP is compiled too, but only with `by_author`. */
export const checkSubmission = (values: { by_author: boolean }, follow: { signal: AbortSignal; onProgress?: (state: { step: CheckName }) => void }) =>
  runJob<{ findings: Finding[]; about: SubmissionAbout; failed: FailedBuild | null }, { step: CheckName }>((job) => window.inkscope.checkSubmission(values, job), follow)
