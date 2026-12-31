import { randomUUID } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const MOST_RECENT = 30
export const APPEARANCES = ['light', 'dark', 'system']

const isRecent = (item) => ['id', 'name', 'folder', 'opened'].every((key) => typeof item?.[key] === 'string') && Number.isInteger(item.tables)

/** What the app remembers between two starts: light or dark, and the recent projects. Never any research data. */
export class AppSettings {
  #file
  #data = { appearance: 'system', recent: [] }

  constructor(folder) {
    this.#file = path.join(folder, 'settings.json')
    try {
      const saved = JSON.parse(readFileSync(this.#file, 'utf8'))
      if (APPEARANCES.includes(saved.appearance)) this.#data.appearance = saved.appearance
      if (Array.isArray(saved.recent)) this.#data.recent = saved.recent.filter(isRecent).slice(0, MOST_RECENT)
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
