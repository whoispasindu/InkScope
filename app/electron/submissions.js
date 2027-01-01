import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { readPdf } from './papers.js'
import { checkOfPaper, checkPlace, checkSave, checkSubmissionRequest } from './submissionRequests.js'

const MOST_UNKNOWN = 20

/** The ZIP for a journal. The engine makes it and looks for problems, and here it must make its PDF alone: in an empty folder, without internet and without the project. */
export class Submissions {
  #ask
  #compiler
  #papers
  #projects
  #room

  /** `room` is a folder of the app for unfinished work. */
  constructor({ ask, compiler, papers, projects, room }) {
    this.#ask = ask
    this.#compiler = compiler
    this.#papers = papers
    this.#projects = projects
    this.#room = room
  }

  ask(operation, values) {
    const checked = checkSubmissionRequest(operation, values)
    return this.#ask(operation, { ...checked, ...(operation === 'copy_picture_in' ? { path: '' } : {}), folder: this.#papers.folder })
  }

  /** Copies a picture that the user chose into the paper, in the place of another one. */
  usePicture(place, file) {
    return this.#ask('copy_picture_in', { ...checkPlace(place), path: file, folder: this.#papers.folder })
  }

  /**
   * Looks for problems. Without any, the ZIP is compiled too, but only if the author asked for the check.
   * `failed` is what LaTeX said if there is no PDF.
   */
  async check(values, { signal, onProgress } = {}) {
    const { by_author } = checkOfPaper(values, 'check')
    const { folder } = this.#papers
    const found = await this.#ask('check_submission', { by_author, folder }, { signal, onProgress })
    if (found.findings.length || !by_author) return { ...found, failed: null }
    onProgress?.({ step: 'build' })
    await rm(this.#room, { recursive: true, force: true }).catch(() => {}) // From a check that could not end
    await mkdir(this.#room, { recursive: true })
    const room = await mkdtemp(path.join(this.#room, 'check-'))
    try {
      return { ...found, failed: null, ...(await this.#build(room, found.about.answers.kept, folder, signal)) }
    } finally {
      await rm(room, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {})
    }
  }

  async #build(room, kept, folder, signal) {
    let made = await this.#compileZip(path.join(room, 'first'), signal)
    if (made.pdf && made.has_list && made.list) {
      const list = path.join(room, 'list.bbl')
      await writeFile(list, made.list)
      const { added } = await this.#ask('add_list_to_submission', { path: list }, { signal })
      if (added) made = await this.#compileZip(path.join(room, 'second'), signal) // The ZIP is another one now.
    }
    const { pdf, log, said, late } = made
    if (!pdf) return { failed: { log, said, late } }
    const names = unknownNames(log)
    const stamp = createHash('sha256').update(names.join('\n')).digest('hex')
    if (names.length && !kept.includes(stamp)) return { findings: [{ check: 'build', kind: 'unknown', ask: true, names: names.slice(0, MOST_UNKNOWN), count: names.length, stamp }] }
    const file = path.join(room, 'made.pdf')
    await writeFile(file, pdf)
    return { about: await this.#ask('keep_submission', { path: file, pages: pagesIn(log), folder }) }
  }

  async #compileZip(place, signal) {
    await mkdir(place)
    const { main, has_list } = await this.#ask('unpack_submission', { path: place }, { signal })
    return { ...(await this.#compiler.compile({ file: path.join(place, ...main.split('/')), signal })), has_list }
  }

  /** The PDF that the last ready ZIP made, or null */
  pdf() {
    if (!this.#projects.current) throw new Error('Open a project first.')
    return readPdf(path.join(this.#projects.current.folder, 'paper', 'submission', 'checked.pdf'))
  }

  /** `choosePath` opens the window of the system for a file name. */
  async save(values, choosePath) {
    const { ready, name } = checkSave(values, 'save')
    const chosen = await choosePath(path.basename(name))
    if (!chosen) return null
    return { about: await this.#ask('save_submission', { path: chosen, ready, folder: this.#papers.folder }), name: path.basename(chosen), folder: path.dirname(chosen) }
  }
}

/** LaTeX breaks the lines of its log after 79 letters. */
const wholeLines = (log) => log.replaceAll('\r\n', '\n').replace(/^(.{79})\n/gm, '$1')

/** Citations and labels that have no target. The PDF shows a question mark for each. */
export function unknownNames(log) {
  const found = wholeLines(log).matchAll(/Warning: (?:Citation|Reference) [`'‘“"]?([^\s`'’”"]{1,300})[`'’”"]? .{0,60}undefined/g)
  return [...new Set([...found].map((one) => one[1]))].sort()
}

/** 0 if the log does not say it */
export function pagesIn(log) {
  return Number(/Output written on .{0,500}?\((\d{1,6}) pages?/s.exec(log)?.[1] ?? 0)
}
