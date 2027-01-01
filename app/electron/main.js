import { app, BrowserWindow, Menu, nativeTheme, session } from 'electron'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { AppSettings } from './appSettings.js'
import { ChosenFiles } from './chosenFiles.js'
import { Closing } from './closing.js'
import { startEngine } from './engine.js'
import { Exports } from './exports.js'
import { Library } from './library.js'
import { LockedCopies } from './lockedCopies.js'
import { runLockingJob } from './lockingJob.js'
import { PaperCompiler } from './paperCompiler.js'
import { askWithoutLatex } from './paperWrites.js'
import { Papers } from './papers.js'
import { Submissions } from './submissions.js'
import { Projects } from './projects.js'
import { openScreenChannels } from './screenChannels.js'

const started = Date.now()
const here = import.meta.dirname
const page = path.join(here, '../dist/index.html')
const exe = process.platform === 'win32' ? '.exe' : ''
const engineFolder = app.isPackaged ? process.resourcesPath : path.join(here, '../../engine/dist')
const examplesFolder = app.isPackaged ? path.join(process.resourcesPath, 'examples') : path.join(here, '../../fixtures/real')
const licencesFolder = app.isPackaged ? path.join(process.resourcesPath, 'licences') : path.join(here, '../../engine/dist/licences')
// Opens the app, reports one real answer from Python as JSON, then closes. Used by automatic tests.
const smokeTest = process.argv.includes('--smoke-test')
// The end of the title bar, behind the window buttons. The same colors are in `src/shared/theme.css`.
const TITLE_BAR = {
  light: { color: '#dfe3ff', symbolColor: '#1b1f27', height: 35 },
  dark: { color: '#232439', symbolColor: '#e8eaee', height: 35 },
}

let engine
let compiler
let zipCompiler
const closing = new Closing()
const theme = () => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light')

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 680,
    minHeight: 520,
    show: false,
    title: 'InkScope',
    backgroundColor: theme() === 'dark' ? '#16181c' : '#f9f9fb',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? undefined : TITLE_BAR[theme()],
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  })
  // The window only ever shows our own page.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  closing.watch(window)
  window.once('ready-to-show', () => window.show())
  window.loadFile(page)
  return window
}

function showTheme() {
  if (process.platform === 'darwin') return
  for (const window of BrowserWindow.getAllWindows()) window.setTitleBarOverlay(TITLE_BAR[theme()])
}

/** The menu is part of the page. Only a Mac needs a real one, for its own shortcuts. */
function setSystemMenu() {
  const isMac = process.platform === 'darwin'
  Menu.setApplicationMenu(isMac ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null)
}

// Two copies of the app would both write the list of recent projects.
if (!smokeTest && !app.requestSingleInstanceLock()) app.quit()
else app.whenReady().then(start)

app.on('second-instance', () => {
  const [window] = BrowserWindow.getAllWindows()
  if (window?.isMinimized()) window.restore()
  window?.focus()
})

function start() {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, allow) => allow(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  setSystemMenu()
  engine = startEngine(path.join(engineFolder, 'inkscope-worker', `inkscope-worker${exe}`), {
    onEvent: (news) => BrowserWindow.getAllWindows().forEach((window) => window.webContents.send('engine:event', news)),
    fontsFolder: path.join(app.getPath('userData'), 'fonts'),
  })
  const latex = {
    own: app.isPackaged ? path.join(process.resourcesPath, 'latex') : path.join(here, '../../latex/dist'),
    data: path.join(app.getPath('userData'), 'latex'),
  }
  compiler = new PaperCompiler(latex)
  zipCompiler = new PaperCompiler({ ...latex, result: 'zip-result' }) // The editor can compile while a ZIP is checked.
  const settings = new AppSettings(app.getPath('userData'))
  nativeTheme.themeSource = settings.appearance
  nativeTheme.on('updated', showTheme)
  const ask = askWithoutLatex((operation, values, job) => engine.ask(operation, values, job), compiler)
  const projects = new Projects({
    settings,
    examplesFolder,
    ask,
    // Not in Documents: Windows can block new apps there, and OneDrive or iCloud would copy the data to the internet.
    defaultParent: path.join(app.getPath('home'), 'InkScope'),
  })
  const files = new ChosenFiles()
  const papers = new Papers({ ask, compiler, projects, settings })
  openScreenChannels({
    page,
    ask,
    settings,
    showTheme,
    licencesFolder,
    closing,
    files,
    projects,
    exports: new Exports({ ask, projects }),
    papers,
    submissions: new Submissions({ ask, compiler: zipCompiler, papers, projects, room: path.join(app.getPath('userData'), 'checking') }),
    library: new Library({ ask, files, papers, projects, settings }),
    copies: new LockedCopies({ ask, files, papers, projects }),
  })

  const window = createWindow()
  if (smokeTest) runSmokeTest(window)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' || smokeTest) app.quit()
})
app.on('will-quit', () => {
  compiler?.close()
  zipCompiler?.close()
  engine?.close()
})

/** “made” if the LaTeX program of the app makes a PDF on this computer, or else what it said */
async function compileSample() {
  const folder = await mkdtemp(path.join(app.getPath('temp'), 'inkscope-sample-'))
  try {
    const file = path.join(folder, 'sample.tex')
    await writeFile(file, '\\documentclass{article}\\usepackage{amsmath}\\begin{document}$x = 1$\\end{document}')
    const { pdf, said } = await compiler.compile({ file })
    return pdf ? 'made' : said
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

/** The size of a small locked file. Locking also opens the file again and checks it. */
async function lockSample() {
  const folder = await mkdtemp(path.join(app.getPath('temp'), 'inkscope-sample-'))
  try {
    const source = path.join(folder, 'sample.txt')
    await writeFile(source, 'x = 1')
    const { size } = await runLockingJob({ job: 'lock', source, target: path.join(folder, 'sample.age'), password: 'only for this test' })
    return size
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

async function runSmokeTest(window) {
  try {
    await new Promise((done) => window.webContents.once('did-finish-load', done))
    const windowMs = Date.now() - started
    const run = (code) => window.webContents.executeJavaScript(code)
    const { result: answer } = await run("window.inkscope.askEngine('ping', {}, 0)")
    const answerMs = Date.now() - started
    const nodeHidden = await run('typeof require === "undefined" && typeof process === "undefined"')
    const text = await run('document.body.innerText')
    const [paper, locked] = await Promise.all([compileSample(), lockSample()])
    console.log(JSON.stringify({ answer, nodeHidden, text, windowMs, answerMs, paper, locked, enginePid: engine.pid }))
  } catch (error) {
    console.log(JSON.stringify({ error: String(error) }))
  }
  // `--stay-open` lets a test kill the app instead of closing it.
  if (!process.argv.includes('--stay-open')) window.close()
}
