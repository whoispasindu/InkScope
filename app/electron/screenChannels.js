import { BrowserWindow, clipboard, dialog, ipcMain, nativeTheme, shell } from 'electron'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkCopy, checkRequest, checkResultsCopy, checkTextCopy } from './engineRequests.js'
import { doiAddress } from './libraryRequests.js'

const DATA_FILES = [
  { name: 'Data files', extensions: ['csv', 'txt', 'tsv', 'dat', 'asc', 'xlsx', 'xlsm'] },
  { name: 'All files', extensions: ['*'] },
]

const SHEET_FILES = [
  { name: 'CSV file', extensions: ['csv'] },
  { name: 'Tab-separated file', extensions: ['tsv'] },
]

const REFERENCE_FILES = [{ name: 'BibTeX file', extensions: ['bib', 'bibtex'] }]
const PAPER_FILES = [{ name: 'ZIP file', extensions: ['zip'] }]

/** Everything a screen may ask for. Only our own page gets an answer, and errors travel as plain text. */
export function openScreenChannels({ page, engine, files, projects, exports, papers, library, settings, showTheme, licencesFolder, closing }) {
  const jobs = new Map()

  const allow = (channel, act) => {
    ipcMain.handle(channel, async (event, ...values) => {
      const frame = event.senderFrame
      if (!frame || frame.parent || frame.url.split('#')[0] !== pathToFileURL(page).href) throw new Error('Unknown page.')
      try {
        return { result: await act(event, ...values) }
      } catch (error) {
        return { error: error.message, cancelled: error.cancelled === true }
      }
    })
  }
  const choose = async (event, options) => {
    const chosen = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), options)
    return chosen.canceled ? [] : chosen.filePaths
  }
  const chooseSheetFile = async (event, name) => {
    const chosen = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Save as a file',
      defaultPath: name,
      filters: SHEET_FILES,
      properties: ['showOverwriteConfirmation', 'createDirectory'],
    })
    return chosen.canceled ? null : chosen.filePath
  }
  const chooseFolder = async (event, title) => (await choose(event, { title, properties: ['openDirectory', 'createDirectory'] }))[0] ?? null

  /** Runs a job that the screen can follow and stop under its number. */
  const runJob = async (event, job, run) => {
    const stop = new AbortController()
    if (Number.isInteger(job)) jobs.set(job, stop)
    try {
      return await run({
        signal: stop.signal,
        onProgress: (state) => event.sender.isDestroyed() || event.sender.send('engine:progress', job, state),
      })
    } finally {
      jobs.delete(job)
    }
  }

  allow('engine:ask', async (event, operation, values, job) => {
    const checked = checkRequest(operation, values, (id) => files.path(id))
    // One step back can also be a step in the text of the paper.
    const all = operation === 'undo' || operation === 'redo' ? { ...checked, folder: papers.folder } : checked
    const answer = await runJob(event, job, (follow) => engine.ask(operation, all, follow))
    if (operation === 'import_files' || operation === 'sheet_from_results') projects.changed(answer.project)
    return answer
  })
  allow('engine:cancel', (_event, job) => jobs.get(job)?.abort())
  const copy = async (operation, values) => {
    const { text, rows, columns } = await engine.ask(operation, values)
    await clipboard.writeText(text)
    return { rows, columns }
  }
  allow('engine:copy', (_event, values) => copy('copy_cells', checkCopy(values)))
  allow('engine:copy-results', (_event, values) => copy('copy_results', checkResultsCopy(values)))
  allow('app:copy-text', (_event, words) => clipboard.writeText(checkTextCopy(words)))

  allow('edit:paste', (event) => event.sender.paste())

  allow('files:choose', async (event) =>
    files.add(await choose(event, { title: 'Choose data files', filters: DATA_FILES, properties: ['openFile', 'multiSelections'] })),
  )
  allow('files:dropped', (_event, paths) => files.add(Array.isArray(paths) ? paths.slice(0, 1000) : []))

  allow('projects:list', () => projects.list())
  allow('projects:current', () => projects.current)
  allow('projects:default-parent', () => ({ id: 0, folder: projects.defaultParent }))
  allow('projects:choose-parent', async (event) => {
    const folder = await chooseFolder(event, 'Choose where to put the project')
    return folder && projects.keepParent(folder)
  })
  allow('projects:free-name', (_event, name) => projects.freeName(path.basename(String(name)).slice(0, 80), 0))
  allow('projects:create', (_event, name, parent) => projects.create(name, parent))
  allow('projects:open', async (event) => {
    const folder = await chooseFolder(event, 'Choose a project folder')
    return folder && projects.openFolder(folder)
  })
  allow('projects:open-recent', (_event, id, recover) => projects.openRecent(id, recover))
  allow('projects:open-example', (_event, id) => projects.openExample(id))
  allow('projects:find', async (event, id) => {
    const folder = await chooseFolder(event, 'Find the project folder')
    return folder && projects.moved(id, folder)
  })
  allow('projects:forget', (_event, id) => projects.forget(id))
  allow('projects:bring-back', () => projects.bringBack())
  allow('projects:close', () => projects.close())
  allow('projects:show-folder', () => projects.current && shell.openPath(projects.current.folder).then(() => null))

  allow('exports:choose-folder', async (event) => {
    const folder = await chooseFolder(event, 'Choose where to save the figures')
    return folder && exports.keepFolder(folder)
  })
  allow('exports:look', (_event, values) => exports.look(values))
  allow('exports:save-figures', (event, values, job) => runJob(event, job, (follow) => exports.saveFigures(values, follow)))
  allow('exports:save-sheet', (event, values, job) => runJob(event, job, (follow) => exports.saveSheet(values, (name) => chooseSheetFile(event, name), follow)))
  allow('exports:save-results', (event, values) => exports.saveResults(values, (name) => chooseSheetFile(event, name)))
  allow('exports:show-folder', (_event, id) => shell.openPath(exports.folder(id)).then(() => null))

  allow('paper:ask', (event, operation, values, job) => runJob(event, job, (follow) => papers.ask(operation, values, follow)))
  allow('paper:choose-folder', async (event) => {
    const folder = await chooseFolder(event, 'Choose the folder of your paper')
    return folder && papers.lookAt(folder)
  })
  allow('paper:choose-zip', async (event) => {
    const [file] = await choose(event, { title: 'Choose the ZIP file of your paper', filters: PAPER_FILES, properties: ['openFile'] })
    return file ? papers.unpack(file) : null
  })
  allow('paper:link', (_event, values) => papers.link(values))
  allow('paper:save-files', async (event) => {
    const folder = await chooseFolder(event, 'Choose where to put the folder “generated”')
    return folder && papers.saveFiles(folder)
  })
  allow('paper:compile', (event, values, job) => runJob(event, job, (follow) => papers.compile(values, follow)))
  allow('paper:last-pdf', () => papers.lastPdf())
  allow('paper:save-pdf', async (event) => {
    const chosen = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Save the PDF',
      defaultPath: `${projects.current?.name ?? 'paper'}.pdf`,
      filters: [{ name: 'PDF file', extensions: ['pdf'] }],
      properties: ['showOverwriteConfirmation', 'createDirectory'],
    })
    if (chosen.canceled) return null
    await papers.savePdf(chosen.filePath)
    return path.basename(chosen.filePath)
  })
  allow('paper:open-file', async (_event, name) => {
    const problem = await shell.openPath(await papers.fileToOpen(name))
    if (problem) throw new Error('This computer has no program for this file. Choose one in the settings of your computer.')
  })

  allow('library:ask', (event, operation, values, job) => runJob(event, job, (follow) => library.ask(operation, values, follow)))
  allow('library:choose-file', async (event) => {
    const chosen = await choose(event, { title: 'Choose a .bib file', filters: REFERENCE_FILES, properties: ['openFile'] })
    return (await files.add(chosen))[0] ?? null
  })
  allow('library:last-file', (_event, name) => library.lastFile(name))
  allow('library:save-file', (event, values) =>
    library.save(values, async (name) => {
      const chosen = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
        title: 'Save a .bib file',
        defaultPath: name,
        filters: REFERENCE_FILES,
        properties: ['showOverwriteConfirmation', 'createDirectory'],
      })
      return chosen.canceled ? null : chosen.filePath
    }),
  )
  allow('library:open-doi', async (event, doi) => {
    const address = doiAddress(doi)
    const { response } = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
      type: 'question',
      message: 'Open this page in your browser?',
      detail: `${address}\n\nInkScope itself does not use the internet.`,
      buttons: ['Open', 'Cancel'],
      defaultId: 0,
      cancelId: 1,
    })
    if (response === 0) await shell.openExternal(address)
  })

  allow('styles:list', () => settings.styles)
  allow('styles:save', (_event, style) => settings.saveStyle(style))
  allow('styles:remove', (_event, name) => settings.removeStyle(name))

  allow('app:left', (event, outcome) => closing.answer(event.sender, outcome))
  allow('app:appearance', () => settings.appearance)
  allow('app:set-appearance', (_event, value) => {
    settings.appearance = value
    nativeTheme.themeSource = value
    showTheme()
  })
  allow('app:show-licences', () => shell.openPath(licencesFolder).then(() => null))
}
