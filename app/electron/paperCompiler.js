import { spawn } from 'node:child_process'
import { cp, mkdir, open, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

const MOST_SAID = 200_000 // Letters
const MOST_LOG = 4 * 1024 * 1024
const MOST_LIST = 20 * 1024 * 1024
const MOST_PDF = 300 * 1024 * 1024
const MINUTE = 60_000

/**
 * Makes the PDF of a paper with our own Tectonic (see `latex/`). The paper can come from a stranger: it reaches only its own folder and starts no program.
 * Tectonic uses the internet only after the user said yes to the download of a package.
 */
export class PaperCompiler {
  #own
  #data
  #start
  #minutes
  #result
  #running = null
  /** Ends when no file of the paper is written any more */
  #writing = Promise.resolve()

  /** `own` is the folder of the LaTeX program in the app, `data` is a folder for the packages that the user downloads. Two compilers need two names for `result`, their folder in `data`. */
  constructor({ own, data, result = 'result', start = spawn, minutes = { offline: 2, download: 10 } }) {
    this.#own = own
    this.#data = data
    this.#result = result
    this.#start = start
    this.#minutes = minutes
  }

  /** `pdf` is null if the paper has a mistake. `log` is what LaTeX wrote, and `said` is what Tectonic said. `list` is the finished list of references. A new call stops the one before. */
  async compile({ file, download = false, signal }) {
    this.#running?.stop.abort()
    const stop = new AbortController()
    const before = Promise.all([this.#running?.done, this.#writing])
    const done = before.then(() => this.#compile(file, download, signal ? AbortSignal.any([stop.signal, signal]) : stop.signal))
    const running = { stop, done: done.then(() => {}, () => {}) }
    this.#running = running
    try {
      return await done
    } finally {
      if (this.#running === running) this.#running = null
    }
  }

  /** Stops LaTeX, and keeps it from starting until `write` is done. Windows does not replace a file that another program reads. */
  async stopFor(write) {
    this.#running?.stop.abort()
    const done = Promise.resolve(this.#running?.done).then(write)
    this.#writing = Promise.all([this.#writing, done.then(() => {}, () => {})])
    return done
  }

  close() {
    this.#running?.stop.abort()
  }

  async #compile(file, download, signal) {
    refuseIfStopped(signal)
    const [files, bundle] = await Promise.all([this.#files(download), this.#text('bundle.txt')])
    const out = path.join(this.#data, this.#result) // Each compiler makes one paper at a time.
    await rm(out, { recursive: true, force: true })
    await mkdir(out, { recursive: true })
    try {
      const options = ['-X', 'compile', '--untrusted', '--bundle', bundle, '--outdir', out, '--keep-logs', '--keep-intermediates', ...(download ? [] : ['--only-cached'])]
      const { code, said, late } = await this.#run([...options, `./${path.basename(file)}`], { cwd: path.dirname(file), files, signal, minutes: download ? this.#minutes.download : this.#minutes.offline })
      refuseIfStopped(signal)
      const result = path.join(out, path.basename(file, path.extname(file)))
      const log = await readAtMost(`${result}.log`, MOST_LOG)
      const pdf = code === 0 ? await readAtMost(`${result}.pdf`, MOST_PDF) : null
      const list = pdf && (await readAtMost(`${result}.bbl`, MOST_LIST))
      return { list, pdf: pdf?.subarray(0, 5).toString('latin1') === '%PDF-' ? pdf : null, log: log?.toString('utf8') ?? '', said, late }
    } finally {
      await rm(out, { recursive: true, force: true }).catch(() => {})
    }
  }

  #run(options, { cwd, files, signal, minutes }) {
    const program = path.join(this.#own, process.platform === 'win32' ? 'tectonic.exe' : 'tectonic')
    return new Promise((resolve, reject) => {
      const env = { ...process.env, TECTONIC_CACHE_DIR: files, TECTONIC_UNTRUSTED_MODE: '1' }
      const child = this.#start(program, options, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
      let said = ''
      let late = false
      const kill = () => child.kill()
      const clock = setTimeout(() => {
        late = true
        kill()
      }, minutes * MINUTE)
      const finish = (act) => {
        clearTimeout(clock)
        signal.removeEventListener('abort', kill)
        act()
      }
      signal.addEventListener('abort', kill, { once: true })
      for (const output of [child.stdout, child.stderr]) {
        output.setEncoding('utf8')
        output.on('data', (piece) => (said = (said + piece).slice(-MOST_SAID)))
      }
      child.on('error', () => finish(() => reject(new Error('The LaTeX program of InkScope is missing or blocked. Install InkScope again.'))))
      child.on('close', (code) => finish(() => resolve({ code, said, late })))
      if (signal.aborted) kill()
    })
  }

  #text(name) {
    return readFile(path.join(this.#own, name), 'utf8').then(
      (text) => text.trim(),
      () => {
        throw new Error('The LaTeX program of InkScope is missing. Install InkScope again.')
      },
    )
  }

  /** The LaTeX files of the app. After the first download it is a copy in the data of the app, because nothing may change inside the app. */
  async #files(download) {
    const own = path.join(this.#own, 'files')
    const copy = path.join(this.#data, 'files')
    const mark = path.join(this.#data, 'version.txt')
    const [version, copied] = await Promise.all([this.#text('version.txt'), readFile(mark, 'utf8').catch(() => '')])
    if (!download && !copied) return own
    if (copied !== version) {
      await cp(own, copy, { recursive: true }) // Downloaded packages of an older InkScope stay.
      await writeFile(mark, version)
    }
    return copy
  }
}

function refuseIfStopped(signal) {
  if (signal.aborted) throw Object.assign(new Error('Stopped.'), { cancelled: true })
}

/** Null if the file is not there. A longer file is cut. */
async function readAtMost(file, most) {
  let handle
  try {
    handle = await open(file)
  } catch {
    return null
  }
  try {
    const size = Math.min((await handle.stat()).size, most)
    const data = Buffer.alloc(size)
    let at = 0
    while (at < size) {
      const { bytesRead } = await handle.read(data, at, size - at, at)
      if (!bytesRead) break
      at += bytesRead
    }
    return data.subarray(0, at)
  } finally {
    await handle.close()
  }
}
