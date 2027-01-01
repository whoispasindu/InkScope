import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { runLockingJob, wordsFor } from './lockingJob.js'
import { matches, object, oneOf, whole } from './valueChecks.js'

const END = '.locked.age'
const FEWEST_LETTERS = 12
const MOST_LETTERS = 200

const MAKE = object({ way: oneOf('all', 'share'), password: (value, name) => lettersOf(value, name, FEWEST_LETTERS) })
const OPEN = object({ file: matches(/^[0-9a-f-]{36}$/), password: (value, name) => lettersOf(value, name, 1), parent: whole(0, 100_000) })

/** Never shows the password, not even in an error. */
function lettersOf(value, name, fewest) {
  if (typeof value !== 'string' || [...value].length < fewest || value.length > MOST_LETTERS) throw new Error(`A ${name} needs ${fewest} to ${MOST_LETTERS} letters.`)
  return value
}

/** Makes one locked file from the open project, and opens such files. The password stays in the memory and is never saved. */
export class LockedCopies {
  #ask
  #files
  #papers
  #projects
  #made = null

  constructor({ ask, files, papers, projects }) {
    this.#ask = ask
    this.#files = files
    this.#papers = papers
    this.#projects = projects
  }

  sizes() {
    return this.#ask('size_of_copy', { folder: this.#papers.folder })
  }

  /** `choosePath` opens the window of the system for a file name, which also asks before it replaces a file. */
  async make(values, choosePath, { signal, onProgress } = {}) {
    const { way, password } = MAKE(values, 'copy')
    const { folder } = this.#papers
    const chosen = await choosePath(`${this.#projects.current.name}${END}`)
    if (!chosen) return null
    const target = path.extname(chosen).toLowerCase() === '.age' ? chosen : `${chosen}${END}`
    if (target !== chosen && existsSync(target)) throw new Error(`There is already a file with the name “${path.basename(target)}”. Choose another name.`)
    onProgress?.({ step: 'pack', done: 0 })
    const { path: content } = await this.#ask('pack_project', { share: way === 'share', folder }, { signal, onProgress })
    const draft = draftBeside(target)
    try {
      const { size } = await runLockingJob({ job: 'lock', source: content, target: draft, password }, { signal, onProgress })
      await moveOver(draft, target)
      this.#made = target
      return { name: path.basename(target), folder: path.dirname(target), size }
    } finally {
      await Promise.all([removeQuietly(path.dirname(content)), removeQuietly(draft)])
    }
  }

  /** The last copy that was made */
  get made() {
    if (!this.#made) throw new Error('Make a locked copy first.')
    return this.#made
  }

  /** What the window shows about a file before it is opened. `folder` is the name of the folder that it becomes. */
  async look(file) {
    const [found] = await this.#files.add([file])
    if (!found) throw new Error(wordsFor('ENOENT'))
    const { mtime } = await stat(file)
    return { ...found, changed: mtime.toISOString(), place: path.dirname(file), folder: folderName(found.name) }
  }

  /** Where the project goes: the first free name in this folder */
  placeFor(file, parent) {
    return this.#projects.placeFor(folderName(path.basename(this.#files.path(file))), parent)
  }

  async open(values, { signal, onProgress } = {}) {
    const { file, password, parent } = OPEN(values, 'copy')
    const place = this.placeFor(file, parent)
    await this.#projects.makeDefaultParent(parent)
    const content = draftBeside(place)
    try {
      await runLockingJob({ job: 'unlock', source: this.#files.path(file), target: content, password }, { signal, onProgress })
      const { folder } = await this.#ask('unpack_project', { path: content, parent: path.dirname(place), name: path.basename(place) }, { signal })
      await removeQuietly(content)
      return await this.#projects.openFolder(folder)
    } finally {
      await removeQuietly(content)
    }
  }
}

/** “Strength.locked.age” and “Strength.locked (1).age” from a browser both become “Strength”. */
export function folderName(file) {
  const name = file.replace(/(\.locked)?( ?\(\d+\))?\.age$/i, '').replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').slice(0, 80).replace(/[ .]+$/, '').trim()
  return !name || /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(name) ? 'Project' : name
}

const draftBeside = (place) => path.join(path.dirname(place), `.inkscope-${randomUUID()}.part`)

/** If a virus scanner still holds the file, it goes away with the next try or the next start. */
const removeQuietly = (place) => rm(place, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {})

async function moveOver(draft, target) {
  for (const pause of [100, 400, 1000, 0]) {
    try {
      return await rename(draft, target)
    } catch (error) {
      if (!pause) throw new Error(wordsFor(error.code))
      await wait(pause)
    }
  }
}
