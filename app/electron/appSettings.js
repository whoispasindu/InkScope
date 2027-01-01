import { randomUUID } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { checkPageStyle } from './engineRequests.js'

const MOST_RECENT = 30
const MOST_STYLES = 50
const MOST_PAPERS = 200
const MOST_REFERENCE_FILES = 200
export const APPEARANCES = ['light', 'dark', 'system']

const isRecent = (item) => ['id', 'name', 'folder', 'opened'].every((key) => typeof item?.[key] === 'string') && Number.isInteger(item.tables)

const isPaper = (item) => ['project', 'folder'].every((key) => typeof item?.[key] === 'string')

const isReferenceFile = (item) => ['project', 'file'].every((key) => typeof item?.[key] === 'string')

const isPageStyle = (item) => {
  try {
    return Boolean(checkPageStyle(item))
  } catch {
    return false
  }
}

/** What the app remembers between two starts: light or dark, the recent projects, the folders of their papers, the .bib files that were imported, and the user's own page styles. Never any research data. */
export class AppSettings {
  #file
  #data = { appearance: 'system', recent: [], papers: [], references: [], styles: [] }

  constructor(folder) {
    this.#file = path.join(folder, 'settings.json')
    try {
      const saved = JSON.parse(readFileSync(this.#file, 'utf8'))
      if (APPEARANCES.includes(saved.appearance)) this.#data.appearance = saved.appearance
      if (Array.isArray(saved.recent)) this.#data.recent = saved.recent.filter(isRecent).slice(0, MOST_RECENT)
      if (Array.isArray(saved.papers)) this.#data.papers = saved.papers.filter(isPaper).slice(0, MOST_PAPERS)
      if (Array.isArray(saved.references)) this.#data.references = saved.references.filter(isReferenceFile).slice(0, MOST_REFERENCE_FILES)
      if (Array.isArray(saved.styles)) this.#data.styles = saved.styles.filter(isPageStyle).slice(0, MOST_STYLES)
    } catch {
      // The first start, or a damaged file. The app then starts with the normal settings.
    }
  }

  get appearance() {
    return this.#data.appearance
  }

  set appearance(value) {
    if (!APPEARANCES.includes(value)) throw new Error('Unknown appearance.')
    this.#data.appearance = value
    this.#save()
  }

  get recent() {
    return this.#data.recent
  }

  /** Puts a project at the top of the list. */
  remember({ name, folder, tables }) {
    const id = this.#data.recent.find((item) => item.folder === folder)?.id ?? randomUUID()
    const others = this.#data.recent.filter((item) => item.id !== id)
    this.recent = [{ id, name, folder, tables, opened: new Date().toISOString() }, ...others]
  }

  set recent(list) {
    this.#data.recent = list.slice(0, MOST_RECENT)
    this.#save()
  }

  /**
   * The folder of the paper that the user chose for this project on this computer, or an empty text.
   * It is not in the project, because a project from a stranger must never choose where InkScope writes.
   */
  paperFolder(project) {
    return this.#data.papers.find((item) => item.project === project)?.folder ?? ''
  }

  rememberPaper(project, folder) {
    this.#data.papers = [{ project, folder }, ...this.#data.papers.filter((item) => item.project !== project)].slice(0, MOST_PAPERS)
    this.#save()
  }

  /** Where the last imported .bib file with this name was on this computer, or an empty text. A project never says which file to read. */
  referenceFile(project, name) {
    return this.#data.references.find((item) => item.project === project && path.basename(item.file) === name)?.file ?? ''
  }

  rememberReferences(project, file) {
    const others = this.#data.references.filter((item) => item.project !== project || path.basename(item.file) !== path.basename(file))
    this.#data.references = [{ project, file }, ...others].slice(0, MOST_REFERENCE_FILES)
    this.#save()
  }

  get styles() {
    return this.#data.styles
  }

  /** Returns the new list. */
  saveStyle(value) {
    const style = checkPageStyle(value)
    const name = style.name.trim()
    if (!name) throw new Error('Type a name.')
    if (this.#data.styles.some((item) => item.name === name)) throw new Error('You already have a style with this name.')
    if (this.#data.styles.length >= MOST_STYLES) throw new Error(`You can keep at most ${MOST_STYLES} styles. Delete one first.`)
    this.#data.styles = [...this.#data.styles, { ...style, name }]
    this.#save()
    return this.#data.styles
  }

  removeStyle(name) {
    this.#data.styles = this.#data.styles.filter((item) => item.name !== name)
    this.#save()
    return this.#data.styles
  }

  #save() {
    const draft = `${this.#file}.new`
    try {
      writeFileSync(draft, JSON.stringify(this.#data, null, 1))
      renameSync(draft, this.#file)
    } catch (error) {
      console.error('The settings could not be saved.', error.message)
    }
  }
}
