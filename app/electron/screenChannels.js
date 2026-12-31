import { BrowserWindow, clipboard, dialog, ipcMain, nativeTheme, shell } from 'electron'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkCopy, checkRequest } from './engineRequests.js'

const DATA_FILES = [
  { name: 'Data files', extensions: ['csv', 'txt', 'tsv', 'dat', 'asc', 'xlsx', 'xlsm'] },
  { name: 'All files', extensions: ['*'] },
]

/** Everything a screen may ask for. Only our own page gets an answer, and errors travel as plain text. */
export function openScreenChannels({ page, engine, files, projects, settings, showTheme }) {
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
  const chooseFolder = async (event, title) => (await choose(event, { title, properties: ['openDirectory', 'createDirectory'] }))[0] ?? null

  allow('engine:ask', async (event, operation, values, job) => {
    const checked = checkRequest(operation, values, (id) => files.path(id))
    const stop = new AbortController()
    if (Number.isInteger(job)) jobs.set(job, stop)
    try {
      const answer = await engine.ask(operation, checked, {
        signal: stop.signal,
        onProgress: (state) => event.sender.isDestroyed() || event.sender.send('engine:progress', job, state),
      })
      if (operation === 'import_files') projects.changed(answer.project)
      return answer
    } finally {
      jobs.delete(job)
    }
  })
  allow('engine:cancel', (_event, job) => jobs.get(job)?.abort())
  allow('engine:copy', async (_event, values) => {
    const { text, rows, columns } = await engine.ask('copy_cells', checkCopy(values))
    await clipboard.writeText(text)
    return { rows, columns }
  })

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

  allow('app:appearance', () => settings.appearance)
  allow('app:set-appearance', (_event, value) => {
    settings.appearance = value
    nativeTheme.themeSource = value
    showTheme()
  })
}
