import { Store } from '../store.ts'
import type { askPaper } from './paperEngine.ts'

/** A text file of the paper, as it is in the editor now */
export interface PaperText {
  name: string
  text: string
  /** InkScope writes this file. */
  locked: boolean
  /** False for a .tex file that the main file does not load */
  used: boolean
  /** Typed here, but not in the file yet */
  waits: boolean
  /** Why the text could not be saved, or empty */
  problem: string
  /** What another program saved while the user typed here. Nothing is saved until the user chooses. */
  other: { text: string; mark: string; changed: string } | null
}

interface PaperTextsState {
  files: readonly PaperText[]
  main: string
  /** True after the files were read for the first time */
  ready: boolean
  /** Why the files cannot be read, or empty */
  problem: string
}

const REST = 500 // Milliseconds after the last key

const words = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** The text files of the paper: loads them, saves what the user types, and sees what other programs change. One thing happens after the other. */
export class PaperTexts extends Store<PaperTextsState> {
  #ask: typeof askPaper
  #rest: number
  /** The mark of each file, as it was read or saved last */
  #marks = new Map<string, string>()
  /** The texts that `leave` kept as a copy, so the same text is kept only once */
  #kept = new Map<string, string>()
  #queue: Promise<unknown> = Promise.resolve()
  #timer: ReturnType<typeof setTimeout> | undefined

  constructor(ask: typeof askPaper, rest = REST) {
    super({ files: [], main: '', ready: false, problem: '' })
    this.#ask = ask
    this.#rest = rest
  }

  /** Reads the files that are new or different. Answers true if a text changed. */
  read(): Promise<boolean> {
    return this.#after(async () => {
      try {
        return await this.#read()
      } catch (error) {
        this.set({ problem: words(error) })
        return false
      }
    })
  }

  /** The user changed a text in the editor. */
  type(name: string, text: string) {
    const file = this.#file(name)
    if (!file || file.locked || file.text === text) return
    this.#change(name, { text, waits: true, problem: '' })
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => void this.save(), this.#rest)
  }

  /** Saves everything that waits. Answers false if something could not be saved. */
  save(): Promise<boolean> {
    clearTimeout(this.#timer)
    return this.#after(async () => {
      for (const { name } of this.now().files.filter((file) => file.waits && !file.other)) await this.#save(name)
      return !this.now().files.some((file) => file.waits)
    })
  }

  /** Before the project, the paper or the app closes: saves everything. A text that cannot be saved is kept as a copy in the project. */
  async leave(): Promise<'saved' | 'kept' | 'lost'> {
    if (await this.save()) return 'saved'
    return this.#after(async () => {
      try {
        for (const { name, text } of this.now().files.filter((file) => file.waits && this.#kept.get(file.name) !== file.text)) {
          await this.#ask('keep_paper_text', { file: name, text })
          this.#kept.set(name, text)
        }
        return 'kept'
      } catch {
        return 'lost'
      }
    })
  }

  /** The user chose one of two texts. The other one is kept as a copy in the project. */
  keep(name: string, which: 'mine' | 'other'): Promise<void> {
    return this.#after(async () => {
      const file = this.#file(name)
      if (!file?.other) return
      const { other, text } = file
      await this.#ask('keep_paper_text', { file: name, text: which === 'mine' ? other.text : text })
      this.#marks.set(name, other.mark)
      if (which === 'other') return this.#change(name, { text: other.text, waits: false, other: null })
      this.#change(name, { other: null })
      await this.#save(name)
    })
  }

  /** Makes a new empty file and reads it. */
  async add(name: string): Promise<string> {
    const made = await this.#after(() => this.#ask('add_paper_text', { file: name }))
    await this.read()
    return made.name
  }

  #after<T>(work: () => Promise<T>): Promise<T> {
    const done = this.#queue.then(work)
    this.#queue = done.catch(() => {})
    return done
  }

  #file = (name: string) => this.now().files.find((file) => file.name === name)

  #change(name: string, changes: Partial<PaperText>) {
    this.set({ files: this.now().files.map((file) => (file.name === name ? { ...file, ...changes } : file)) })
  }

  async #read(): Promise<boolean> {
    const { main, files: found } = await this.#ask('paper_source', { known: Object.fromEntries(this.#marks) })
    const before = new Map(this.now().files.map((file) => [file.name, file]))
    let changed = !this.now().ready
    const files: PaperText[] = []
    for (const { name, mark, text, locked, used } of found) {
      const old = before.get(name)
      before.delete(name)
      const isNew = text !== null && text !== old?.text
      if (old?.other) files.push({ ...old, used, other: text === null ? old.other : { text, mark, changed: old.other.changed } })
      else if (old?.waits) files.push({ ...old, used }) // Saving it finds out if another program changed it too.
      else {
        this.#marks.set(name, mark)
        files.push({ name, text: text ?? old?.text ?? '', locked, used, waits: false, problem: '', other: null })
        changed ||= isNew
      }
    }
    for (const gone of before.values()) {
      if (gone.waits) files.push(gone) // The file was removed while the user typed in it. Saving makes it again.
      else {
        this.#marks.delete(gone.name)
        changed = true
      }
    }
    this.set({ files, main, ready: true, problem: '' })
    return changed
  }

  async #save(name: string) {
    const { text } = this.#file(name)!
    try {
      const answer = await this.#ask('save_paper_text', { file: name, text, mark: this.#marks.get(name) ?? '' })
      if (answer.saved) {
        this.#marks.set(name, answer.mark)
        // The user may have typed more in this time. Then the next save follows by itself.
        this.#change(name, { waits: this.#file(name)!.text !== text, problem: '' })
      } else if (answer.text === this.#file(name)!.text) {
        this.#marks.set(name, answer.mark)
        this.#change(name, { waits: false, problem: '' })
      } else this.#change(name, { other: { text: answer.text, mark: answer.mark, changed: answer.changed } })
    } catch (error) {
      this.#change(name, { problem: words(error) })
    }
  }
}
