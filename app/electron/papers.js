import { copyFile, lstat, readFile, realpath, rename, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ChosenFolders } from './chosenFolders.js'
import { checkCompile, checkPaperLink, checkPaperRequest } from './engineRequests.js'

const GENERATED = 'generated'
const TEXTS = ['.tex', '.bib']
const MOST_PDF = 300 * 1024 * 1024

/** A PDF inside a project with its time, or null. Never follows a link to another place. */
export async function readPdf(file) {
  const about = await lstat(file).catch(() => null)
  return about?.isFile() && about.size <= MOST_PDF ? { pdf: await readFile(file), at: about.mtime.toISOString() } : null
}

/** The LaTeX paper of the open project. The folder comes from the user or from the settings of this computer, never from a screen or from the project. */
export class Papers {
  #ask
  #compiler
  #projects
  #settings
  #folders = new ChosenFolders()
  #zip = ''

  constructor({ ask, compiler, projects, settings }) {
    this.#ask = ask
    this.#compiler = compiler
    this.#projects = projects
    this.#settings = settings
  }

  /** The folder that the user chose for the paper of this project, or an empty text */
  get folder() {
    if (!this.#projects.current) throw new Error('Open a project first.')
    return this.#settings.paperFolder(this.#projects.current.id)
  }

  async ask(operation, values, job) {
    return this.#ask(operation, { ...checkPaperRequest(operation, values), folder: this.folder }, job)
  }

  /** What is in a folder that the user chose. The screen gets a number for the folder. */
  async lookAt(folder) {
    const found = await this.#ask('look_at_paper', { folder })
    return { ...found, source: 'folder', ...this.#folders.keep(folder) }
  }

  async unpack(file) {
    const found = await this.#ask('open_paper_zip', { path: file })
    this.#zip = path.basename(file)
    return { ...found, source: 'copy', id: 0, folder: this.#zip }
  }

  async link(values) {
    const { source, folder: id, main } = checkPaperLink(values)
    const folder = source === 'folder' ? this.#folders.path(id) : ''
    if (source === 'folder' && !folder) throw new Error('Choose the folder again.')
    const answer = await this.#ask('link_paper', { source, main, folder, zip_name: source === 'copy' ? this.#zip : '' })
    if (folder) this.#settings.rememberPaper(this.#projects.current.id, folder)
    return answer
  }

  async saveFiles(folder) {
    const { files } = await this.#ask('save_paper_files', { path: folder })
    return { files, folder }
  }

  /** Makes the PDF of the paper. A good one is kept in the project, so it is there again after the next start. */
  async compile(values, { signal } = {}) {
    const { download } = checkCompile(values)
    const { main } = await this.#ask('paper_place', {})
    const [file, kept] = [await this.fileToOpen(main), this.#lastPdf]
    const { list: _, ...answer } = await this.#compiler.compile({ file, download, signal })
    if (!answer.pdf) return { ...answer, at: '' }
    await writeFile(`${kept}.new`, answer.pdf)
    await rename(`${kept}.new`, kept)
    return { ...answer, at: new Date().toISOString() }
  }

  get #lastPdf() {
    if (!this.#projects.current) throw new Error('Open a project first.')
    return path.join(this.#projects.current.folder, 'paper', 'last.pdf')
  }

  /** The PDF of the last good compile, or null */
  async lastPdf() {
    return readPdf(this.#lastPdf)
  }

  async savePdf(target) {
    await copyFile(this.#lastPdf, target).catch((error) => {
      throw new Error(error.code === 'ENOENT' ? 'There is no PDF yet. Compile your paper first.' : 'The PDF could not be saved there. Is it open in another program?')
    })
  }

  /** The path of a text file of the paper, or of the folder that InkScope writes. Nothing else can be opened. */
  async fileToOpen(name) {
    const { source, main } = await this.#ask('paper_place', {}) // Never remembered, because the user can change the paper at any time.
    const root = source === 'copy' ? path.join(this.#projects.current.folder, 'paper', 'source') : source && this.folder
    if (typeof name !== 'string' || !root) throw new Error('This file is not part of the paper.')
    const isFolder = name === GENERATED
    const wanted = path.join(root, isFolder ? path.join(path.dirname(main), GENERATED) : name)
    const [realRoot, real] = await Promise.all([realpath(root), realpath(wanted)]).catch(() => {
      throw new Error('This file is not there any more.')
    })
    const inside = path.relative(realRoot, real)
    const about = await stat(real)
    const good = isFolder ? about.isDirectory() : about.isFile() && TEXTS.includes(path.extname(real).toLowerCase())
    if (!good || !inside || inside.startsWith('..') || path.isAbsolute(inside)) throw new Error('This file is not part of the paper.')
    return real
  }
}
