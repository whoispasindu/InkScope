import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

/** The published data in `fixtures/real`, shipped with the app. An example opens as a new project. */
const EXAMPLES = {
  rubber: { name: 'Rubber tensile tests', files: ['materials/rubber.xlsx'] },
  spectra: {
    name: 'Copper chloride spectra',
    files: [
      'chemistry/Rb2CuCl4_H2O2_Absorption.csv',
      'chemistry/Rb2CuCl4_H2O2_Raman_spectrum_a.txt',
      'chemistry/Rb2CuCl4_H2O2_Raman_spectrum_b.csv.txt',
      'chemistry/Rb2CuCl4_H2O2_XRD_processed.txt',
      'chemistry/Rb2CuCl42H2O_FTIR_INGAS_3000.CSV',
      'chemistry/RbCuCl2H2O_FTIR_DTGS_5mg.CSV',
    ],
  },
  penguins: { name: 'Penguin measurements', files: ['biology/penguins.csv'] },
  wave: {
    name: 'First gravitational wave',
    files: ['physics/fig1-observed-H.txt', 'physics/fig1-observed-L.txt', 'physics/fig1-waveform-H.txt', 'physics/fig1-residual-H.txt'],
  },
}

/** Creates and opens projects, and keeps the recent list up to date. Paths stay on this side. */
export class Projects {
  #ask
  #settings
  #examples
  #parents = new Map()
  #open = null
  #listBefore = []

  constructor({ ask, settings, examplesFolder, defaultParent }) {
    this.#ask = ask
    this.#settings = settings
    this.#examples = examplesFolder
    this.defaultParent = defaultParent
  }

  /** Remembers a folder that the user chose for new projects, under a number for the screen. */
  keepParent(folder) {
    const id = this.#parents.size + 1
    this.#parents.set(id, folder)
    return { id, folder }
  }

  #parent(id) {
    if (id === 0) return this.defaultParent
    if (!this.#parents.has(id)) throw new Error('Choose the folder again.')
    return this.#parents.get(id)
  }

  /** The first free name: “Rubber”, “Rubber 2”, … */
  freeName(name, parentId = 0) {
    const parent = this.#parent(parentId)
    let free = name
    for (let number = 2; existsSync(path.join(parent, free)); number++) free = `${name} ${number}`
    return free
  }

  async create(name, parentId) {
    if (typeof name !== 'string') throw new Error('Type a name.')
    const parent = this.#parent(parentId)
    if (parent === this.defaultParent) {
      await mkdir(parent, { recursive: true }).catch(() => {
        throw new Error(`This computer does not let InkScope make the folder ${parent}. Choose “New project” and another folder.`)
      })
    }
    return this.#opened(await this.#ask('create_project', { parent, name }))
  }

  async openFolder(folder, recover = false) {
    return this.#opened(await this.#ask('open_project', { folder, recover }))
  }

  openRecent(id, recover) {
    return this.openFolder(this.#recent(id).folder, recover === true)
  }

  async openExample(id) {
    if (!Object.hasOwn(EXAMPLES, id)) throw new Error('This example does not exist.')
    const { name, files } = EXAMPLES[id]
    await this.create(this.freeName(name), 0)
    const paths = files.map((file) => path.join(this.#examples, file))
    const requests = await Promise.all(
      paths.map(async (file) => {
        const sheets = await this.#ask('list_sheets', { path: file })
        return { path: file, keep: 'copy', tables: sheets.length ? sheets.map((sheet) => ({ sheet })) : [{}] }
      }),
    )
    return this.changed((await this.#ask('import_files', { files: requests })).project)
  }

  /** Call this with every new description of the open project, so the recent list shows the right number of tables. */
  changed(project) {
    return this.#opened(project)
  }

  async close() {
    this.#open = null
    await this.#ask('close_project', {})
  }

  get current() {
    return this.#open
  }

  list() {
    return this.#settings.recent.map(({ id, name, folder, tables, opened }) => ({
      id, name, tables, opened, folder, found: existsSync(path.join(folder, 'project.json')) || existsSync(path.join(folder, 'history')),
    }))
  }

  /** Removes one project from the list, or all with `null`. The folder of the project stays. */
  forget(id) {
    this.#listBefore = this.#settings.recent
    this.#settings.recent = id === null ? [] : this.#listBefore.filter((item) => item.id !== id)
  }

  /** Undo for `forget`. */
  bringBack() {
    this.#settings.recent = this.#listBefore
  }

  /** The user moved the project folder and shows where it is now. */
  async moved(id, folder) {
    const project = await this.openFolder(folder)
    if (this.#settings.recent.some((item) => item.id === id && item.folder !== folder)) this.forget(id)
    return project
  }

  #recent(id) {
    const found = this.#settings.recent.find((item) => item.id === id)
    if (!found) throw new Error('This project is not in the list any more.')
    return found
  }

  #opened(project) {
    this.#open = project
    this.#settings.remember({ name: project.name, folder: project.folder, tables: project.tables.length })
    return project
  }
}
