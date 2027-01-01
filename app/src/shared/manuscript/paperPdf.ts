import { EngineProblem } from '../engine.ts'
import { Store } from '../store.ts'
import type { CompiledPaper, compilePaper } from './paperEngine.ts'

interface PaperPdfState {
  /** The last good PDF, also if the paper has a mistake now */
  pdf: Uint8Array | null
  /** When it was made */
  at: Date | null
  busy: boolean
  /** What LaTeX said the last time. Null before the first time */
  made: Omit<CompiledPaper, 'pdf' | 'at'> | null
  /** True if the last time gave no PDF */
  failed: boolean
  /** Why LaTeX could not start, or empty */
  problem: string
  /** Compile when the user stops typing */
  auto: boolean
}

export const REST = 1100 // Milliseconds after the last key

interface Asks {
  compile: typeof compilePaper
  last: () => Promise<{ pdf: Uint8Array; at: string } | null>
  /** Saves the texts first, because LaTeX reads the files. */
  save: () => Promise<unknown>
}

/** Makes the PDF of the paper, and keeps the last good one. A new start stops the one before. */
export class PaperPdf extends Store<PaperPdfState> {
  #asks: Asks
  #rest: number
  #timer: ReturnType<typeof setTimeout> | undefined
  #running: AbortController | null = null

  constructor(asks: Asks, rest = REST) {
    super({ pdf: null, at: null, busy: false, made: null, failed: false, problem: '', auto: true })
    this.#asks = asks
    this.#rest = rest
  }

  /** Shows the PDF from the last time the project was open. */
  async open() {
    const last = await this.#asks.last()
    if (last && !this.now().pdf) this.set({ pdf: last.pdf, at: new Date(last.at) })
  }

  setAuto(auto: boolean) {
    this.set({ auto })
    if (!auto) this.wait()
  }

  /** Compiles after a short rest, if the user wants this. */
  soon() {
    this.wait()
    if (this.now().auto) this.#timer = setTimeout(() => void this.compile(), this.#rest)
  }

  /** Not now, because the user is in the middle of a command. */
  wait() {
    clearTimeout(this.#timer)
  }

  async compile(download = false): Promise<void> {
    this.wait()
    this.#running?.abort()
    const running = new AbortController()
    this.#running = running
    this.set({ busy: true })
    try {
      await this.#asks.save()
      const { pdf, at, ...made } = await this.#asks.compile({ download }, running.signal)
      if (this.#running !== running) return
      this.set({ busy: false, made, failed: !pdf, problem: '', ...(pdf ? { pdf, at: new Date(at) } : {}) })
    } catch (error) {
      if (this.#running !== running) return
      const stopped = error instanceof EngineProblem && error.cancelled
      this.set({ busy: false, problem: stopped ? '' : error instanceof Error ? error.message : String(error) })
      if (stopped) this.#timer = setTimeout(() => void this.compile(download), this.#rest) // A file of the paper was written in this moment.
    }
  }

  close() {
    this.wait()
    this.#running?.abort()
    this.#running = null
  }
}
