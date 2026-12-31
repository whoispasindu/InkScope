import { app, BrowserWindow, ipcMain, session } from 'electron'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { startEngine } from './engine.js'

const started = Date.now()
const here = import.meta.dirname
const page = path.join(here, '../dist/index.html')
const exe = process.platform === 'win32' ? '.exe' : ''
const engineFolder = app.isPackaged ? process.resourcesPath : path.join(here, '../../engine/dist')
// Opens the app, reports one real answer from Python as JSON, then closes. Used by automatic tests.
const smokeTest = process.argv.includes('--smoke-test')

let engine

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 680,
    minHeight: 480,
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  // The window only ever shows our own page.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.loadFile(page)
  return window
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, allow) => allow(false))
  engine = startEngine(path.join(engineFolder, 'inkscope-worker', `inkscope-worker${exe}`))

  ipcMain.handle('engine:ping', (event) => {
    if (event.senderFrame?.url !== pathToFileURL(page).href) throw new Error('Unknown page.')
    return engine.ask('ping')
  })

  const window = createWindow()
  if (smokeTest) runSmokeTest(window)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' || smokeTest) app.quit()
})
app.on('will-quit', () => engine?.close())

async function runSmokeTest(window) {
  try {
    await new Promise((done) => window.webContents.once('did-finish-load', done))
    const windowMs = Date.now() - started
    const run = (code) => window.webContents.executeJavaScript(code)
    const answer = await run('window.inkscope.ping()')
    const answerMs = Date.now() - started
    const nodeHidden = await run('typeof require === "undefined" && typeof process === "undefined"')
    const text = await run('document.body.innerText')
    console.log(JSON.stringify({ answer, nodeHidden, text, windowMs, answerMs, enginePid: engine.pid }))
  } catch (error) {
    console.log(JSON.stringify({ error: String(error) }))
  }
  // `--stay-open` lets a test kill the app instead of closing it.
  if (!process.argv.includes('--stay-open')) window.close()
}
