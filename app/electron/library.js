import { existsSync } from 'node:fs'
import path from 'node:path'
import { checkLibraryRequest, checkSave } from './libraryRequests.js'

const ENDS = ['.bib', '.bibtex']

/** The references of the open project. Paths of .bib files stay on this side. */
export class Library {
  #ask
  #files
  #papers
  #projects
  #settings

  constructor({ ask, files, papers, projects, settings }) {
    this.#ask = ask
    this.#files = files
    this.#papers = papers
    this.#projects = projects
    this.#settings = settings
  }

  async ask(operation, values, job) {
    const checked = checkLibraryRequest(operation, values, (id) => this.#files.path(id))
    const answer = await this.#ask(operation, { ...checked, folder: this.#papers.folder }, job)
    if (operation === 'import_references') this.#settings.rememberReferences(this.#projects.current.id, checked.path)
    return answer
  }

  /** The file that was imported before under this name. Null if it is not there any more, or if it was on another computer. */
  async lastFile(name) {
    if (!this.#projects.current || typeof name !== 'string') return null
    const file = this.#settings.referenceFile(this.#projects.current.id, name)
    return file ? ((await this.#files.add([file]))[0] ?? null) : null
  }

  /** `choosePath` opens the window of the system for a file name, which also asks before it replaces a file. */
  async save(values, choosePath) {
    const { items } = checkSave(values)
    const chosen = await choosePath(`${this.#projects.current?.name ?? 'references'}.bib`)
    if (!chosen) return null
    const file = ENDS.includes(path.extname(chosen).toLowerCase()) ? chosen : `${chosen}.bib`
    if (file !== chosen && existsSync(file)) throw new Error(`There is already a file with the name “${path.basename(file)}”. Choose another name.`)
    return { ...(await this.#ask('save_references', { items, path: file })), file: path.basename(file) }
  }
}
