import { app, BrowserWindow, clipboard, dialog, ipcMain } from 'electron'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

const CTRL = process.platform === 'darwin' ? 4 : 2
const KEY_CODES = {
  Enter: 13, Escape: 27, Tab: 9, Delete: 46, Backspace: 8, F2: 113, ' ': 32,
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, PageUp: 33, PageDown: 34, End: 35, Home: 36,
}

/** How long a test waits for something on the screen. Only a limit: a busy test computer can be slow, and `speed.js` measures the speed. */
const PATIENCE = 20
/** An answer that takes longer is reported, also if the test passes. */
const SLOW = 3000

/** The requests of the screen that have no answer yet, with the time when they began */
const open = new Set()
/** Requests that took long, as text */
export const slowRequests = []
const age = ({ name, start }) => `${name} (${Date.now() - start} ms)`

/** With a number here, cells arrive that many milliseconds later, as on a slow computer. */
export const slowness = { cells: 0 }
const handle = ipcMain.handle.bind(ipcMain)
ipcMain.handle = (channel, act) =>
  handle(channel, async (event, ...values) => {
    if (slowness.cells && values[0] === 'read_rows') await wait(slowness.cells)
    const request = { name: typeof values[0] === 'string' ? `${channel} ${values[0]}` : channel, start: Date.now() }
    open.add(request)
    try {
      return await act(event, ...values)
    } finally {
      open.delete(request)
      if (Date.now() - request.start > SLOW) slowRequests.push(age(request))
    }
  })

/** Starts the real app with empty folders of its own, so a test never touches the projects or settings of the user. */
export async function startApp() {
  const folder = mkdtempSync(path.join(tmpdir(), 'inkscope-test-'))
  app.setPath('userData', path.join(folder, 'settings'))
  app.setPath('home', path.join(folder, 'home'))
  await import('../../electron/main.js')
  await app.whenReady()
  while (!BrowserWindow.getAllWindows().length) await wait(20)
  const [window] = BrowserWindow.getAllWindows()
  if (window.webContents.isLoading()) await new Promise((done) => window.webContents.once('did-finish-load', done))
  return { folder, window, page: new Page(window) }
}

/** The next “choose a file” window answers with these paths. */
export function answerDialog(...filePaths) {
  dialog.showOpenDialog = async () => ({ canceled: filePaths.length === 0, filePaths })
  dialog.showSaveDialog = async () => ({ canceled: filePaths.length === 0, filePath: filePaths[0] })
}

/** Takes what the app copies, so a test never changes the clipboard of the user. */
export function catchCopies() {
  const copied = { text: '' }
  clipboard.writeText = async (text) => void (copied.text = text)
  return copied
}

/** Uses the page like a person: with the mouse, the keyboard, and by reading what is on the screen. */
class Page {
  #contents
  #sent = new Set()
  problems = []

  constructor(window) {
    this.#contents = window.webContents
    this.#contents.debugger.attach('1.3')
    this.#contents.on('console-message', (event) => event.level === 'error' && this.problems.push(event.message))
    this.#send('Emulation.setFocusEmulationEnabled', { enabled: true })
    this.resize(1440, 900)
  }

  /** What the test waits for, for the message when its time is over */
  get waits() {
    return [...this.#sent, ...open].map(age).join(', ') || 'nothing'
  }

  #follow(name, answer) {
    const asked = { name, start: Date.now() }
    this.#sent.add(asked)
    return answer.finally(() => this.#sent.delete(asked))
  }

  #send(method, values) {
    return this.#follow(method, this.#contents.debugger.sendCommand(method, values))
  }

  /** Runs a function in the page. It can only use its own arguments, and an argument can be a function too. */
  run(work, ...values) {
    const written = values.map((value) => (typeof value === 'function' ? `(${value})` : JSON.stringify(value)))
    return this.#follow(String(work).slice(0, 150), this.#contents.executeJavaScript(`(${work})(${written.join(',')})`))
  }

  text(selector = 'body') {
    return this.run((wanted) => document.querySelector(wanted)?.innerText ?? '', selector)
  }

  /** Waits until the page function returns something true, and returns it. */
  until(what, work, ...values) {
    return this.untilWithin(PATIENCE, what, work, ...values)
  }

  /** The same with another limit in seconds, for work that can really take long */
  async untilWithin(seconds, what, work, ...values) {
    const end = Date.now() + seconds * 1000
    for (;;) {
      const found = await this.run(work, ...values)
      if (found) return found
      if (Date.now() > end) {
        const place = await this.run(() => [document.activeElement?.className, document.querySelector('.sheet-place')?.innerText, document.querySelector('.toast')?.innerText, document.querySelector('.status-bar')?.innerText].join(' | '))
        throw new Error(`Waited too long: ${what}\nNo answer yet: ${this.waits}\nFocus | cell | message | status: ${place}\n${(await this.text()).slice(0, 300)}`)
      }
      await wait(15)
    }
  }

  see(text, selector = 'body') {
    return this.until(`“${text}” in ${selector}`, (wanted, place) => [...document.querySelectorAll(place)].some((item) => item.innerText.includes(wanted)), text, selector)
  }

  async mouse(type, x, y, more = {}) {
    await this.#send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more })
  }

  async clickAt(x, y, more) {
    await this.mouse('mousePressed', x, y, more)
    await this.mouse('mouseReleased', x, y, more)
  }

  /** The middle of the first visible part with this selector and text or label */
  middleOf(selector, text = '') {
    return this.until(`${selector} “${text}”`, (wanted, words) => {
      for (const item of document.querySelectorAll(wanted)) {
        if (item.disabled || !`${item.innerText} ${item.getAttribute('aria-label') ?? ''} ${item.title}`.includes(words)) continue
        item.scrollIntoView({ block: 'nearest' })
        const box = item.getBoundingClientRect()
        if (box.width) return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      }
      return null
    }, selector, text)
  }

  async click(selector, text) {
    let place = await this.middleOf(selector, text)
    for (let before; !before || before.x !== place.x || before.y !== place.y; place = await this.middleOf(selector, text)) before = place // Not while it moves
    await this.clickAt(place.x, place.y)
  }

  /** “Ctrl+Shift+ArrowDown”, “F2”, “a” */
  async press(shortcut) {
    const parts = shortcut.split('+')
    const key = parts.pop()
    const modifiers = (parts.includes('Ctrl') ? CTRL : 0) + (parts.includes('Shift') ? 8 : 0)
    const code = KEY_CODES[key] ?? key.toUpperCase().charCodeAt(0)
    // On a Mac the menu of the system does this, and a test cannot press the keys of that menu.
    const commands = process.platform === 'darwin' && shortcut === 'Ctrl+c' ? ['copy'] : []
    const text = key.length === 1 && !parts.includes('Ctrl') ? key : key === 'Enter' ? '\r' : undefined
    await this.#send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, modifiers, text, windowsVirtualKeyCode: code, commands })
    await this.#send('Input.dispatchKeyEvent', { type: 'keyUp', key, modifiers, windowsVirtualKeyCode: code })
  }

  async type(text) {
    await this.#send('Input.insertText', { text })
  }

  /** What Ctrl+V does, with this text on the clipboard */
  paste(text) {
    return this.run((words) => {
      const data = new DataTransfer()
      data.setData('text/plain', words)
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    }, text)
  }

  /** Replaces the text of a field. */
  async fillIn(selector, text) {
    await this.until(selector, (wanted) => Boolean(document.querySelector(wanted)), selector)
    await this.run((wanted) => {
      const field = document.querySelector(wanted)
      field.focus()
      field.select()
    }, selector)
    await this.type(text)
  }

  async wheel(x, y, deltaY) {
    await this.#send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY })
  }

  /** The page gets this size also on a computer with a smaller screen. */
  async resize(width, height) {
    await this.#send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await wait(250)
  }

  async picture(file) {
    await wait(250)
    writeFileSync(file, Buffer.from((await this.#send('Page.captureScreenshot')).data, 'base64'))
  }
}
