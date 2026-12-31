import { existsSync } from 'node:fs'
import path from 'node:path'
import { ChosenFolders } from './chosenFolders.js'
import { checkFigureFiles, checkFigureNames, checkResultsExport, checkSheetExport } from './engineRequests.js'

/** Saves figures and sheets outside the app. The screen knows only the number and the name of a folder that the user chose. */
export class Exports {
  #ask
  #projects
  #folders = new ChosenFolders()

  constructor({ ask, projects }) {
    this.#ask = ask
    this.#projects = projects
  }

  keepFolder(folder) {
    return this.#folders.keep(folder)
  }

  /** Which of these files are in the folder now */
  look(values) {
    const { folder, names } = checkFigureNames(values)
    return this.#ask('look_for_files', { folder: this.#folders.path(folder), names })
  }

  saveFigures(values, job) {
    const { folder, ...rest } = checkFigureFiles(values)
    return this.#ask('save_figures', { ...rest, folder: this.#folders.path(folder) }, job)
  }

  async saveSheet(values, choosePath, job) {
    const { table, name } = checkSheetExport(values)
    return this.#saveTable(name, choosePath, (file) => this.#ask('save_sheet', { table, path: file }, job))
  }

  async saveResults(values, choosePath) {
    const { analysis, name } = checkResultsExport(values)
    return this.#saveTable(name, choosePath, (file) => this.#ask('save_results', { analysis, path: file }))
  }

  /** `choosePath` opens the window of the system for a file name, which also asks before it replaces a file. */
  async #saveTable(name, choosePath, save) {
    const chosen = await choosePath(`${name.replace(/[^\p{L}\p{N} ._()-]/gu, '_').slice(0, 80).trim() || 'Sheet'}.csv`)
    if (!chosen) return null
    const file = path.extname(chosen) ? chosen : `${chosen}.csv`
    if (file !== chosen && existsSync(file)) throw new Error(`There is already a file with the name “${path.basename(file)}”. Choose another name.`)
    return { ...(await save(file)), file: path.basename(file) }
  }

  /** The folder with this number, or the one for figures in the project */
  folder(id) {
    const chosen = this.#folders.path(id)
    if (chosen) return chosen
    if (!this.#projects.current) throw new Error('Open a project first.')
    return path.join(this.#projects.current.folder, 'figures')
  }
}
