import { EngineProblem } from '../../shared/engine.ts'
import { saveTextsFirst } from '../../shared/library/paperEntries.ts'
import type { PaperTexts } from '../../shared/manuscript/paperTexts.ts'
import { Store } from '../../shared/store.ts'
import { paperProblems } from '../editor/latexProblems.ts'
import type { askSubmission, CheckName, checkSubmission, FailedBuild, Finding, SubmissionAbout, SubmissionAnswers } from './submissionEngine.ts'

const MOST_MISTAKES = 5 // One mistake in LaTeX often makes many others.
const MOST_KEPT = 100

/** What the compile of the ZIP found */
interface Build {
  /** It counts only for the files with this stamp. */
  stamp: string
  findings: Finding[]
  /** True if the files can be right, and only this computer cannot make the PDF */
  raw: boolean
  log: string
}

interface SubmissionState {
  /** Null until it was read for the first time */
  about: SubmissionAbout | null
  /** Why the last request failed, or empty */
  problem: string
  /** The check that runs now, or empty */
  step: CheckName | ''
  /** Null if there was no check since the project was opened, or if its ZIP is ready */
  found: Finding[] | null
  build: Build | null
}

interface Asks {
  ask: typeof askSubmission
  check: typeof checkSubmission
}

const words = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** The check before a submission. It goes on while the author looks at another page. */
export class PaperSubmission extends Store<SubmissionState> {
  #texts: PaperTexts
  #asks: Asks
  #running: AbortController | null = null
  #lookAfter = false

  constructor(texts: PaperTexts, asks: Asks) {
    super({ about: null, problem: '', step: '', found: null, build: null })
    this.#texts = texts
    this.#asks = asks
  }

  /** Reads what would go into the ZIP now. After a check with findings, it also looks which of them are still there. */
  async look(): Promise<void> {
    if (this.now().step) {
      this.#lookAfter = true
      return
    }
    await this.#run(async (signal, isNow) => {
      await this.#texts.save()
      if (!this.now().found) {
        const about = await this.#asks.ask('submission', {})
        if (isNow()) this.set({ about, problem: '' })
        return
      }
      const { findings, about } = await this.#asks.check({ by_author: false }, { signal })
      if (isNow()) this.set({ about, found: findings, problem: '' })
    })
  }

  /** The whole check. `linked` are the names of the linked numbers, to explain a mistake with one of them. */
  async check(linked: string[]): Promise<void> {
    if (this.now().step) return
    this.set({ step: 'files' })
    await this.#run(async (signal, isNow) => {
      await saveTextsFirst(this.#texts)
      const { findings, about, failed } = await this.#asks.check({ by_author: true }, { signal, onProgress: ({ step }) => isNow() && this.set({ step }) })
      const build = failed ? this.#explain(failed, about.stamp, linked) : { stamp: about.stamp, findings: findings.filter((one) => one.check === 'build'), raw: false, log: '' }
      const noted = failed ? await this.#asks.ask('note_submission', { raw: build.raw }) : about
      if (!isNow()) return
      const isReady = !failed && !findings.length
      this.set({ step: '', about: noted, problem: '', found: isReady ? null : findings.filter((one) => one.check !== 'build'), build: isReady ? null : build })
    })
    if (!this.#lookAfter) return
    this.#lookAfter = false
    await this.look()
  }

  /** Stops the check. What was found before stays. */
  stop() {
    this.#running?.abort()
    this.#running = null
    this.set({ step: '' })
  }

  async decide(changes: Partial<SubmissionAnswers>): Promise<void> {
    const { about } = this.now()
    if (!about) return
    const answers = { ...about.answers, ...changes }
    this.set({ about: await this.#asks.ask('decide_submission', { answers: { ...answers, kept: answers.kept.slice(-MOST_KEPT) } }) })
    await this.look()
  }

  /** Runs one thing at a time. A newer one stops the one before. */
  async #run(work: (signal: AbortSignal, isNow: () => boolean) => Promise<void>) {
    this.#running?.abort()
    const running = new AbortController()
    this.#running = running
    const isNow = () => this.#running === running
    try {
      await work(running.signal, isNow)
    } catch (error) {
      if (isNow()) this.set({ step: '', problem: error instanceof EngineProblem && error.cancelled ? '' : words(error) })
    }
  }

  #explain(failed: FailedBuild, stamp: string, linked: string[]): Build {
    const { files, main } = this.#texts.now()
    const problems = paperProblems(failed, [...files], main, linked)
    const missing = problems.filter((problem) => problem.missing)
    const raw = failed.late || missing.length > 0 || problems.some((problem) => problem.onlyHere)
    return {
      stamp, raw, log: failed.log || failed.said,
      findings: (missing.length ? missing : problems).slice(0, MOST_MISTAKES).map((problem) => ({
        check: 'build', ask: raw, kind: 'mistake', title: problem.title, help: problem.help, raw: problem.raw, place: problem.place, package: problem.missing ?? '',
      })),
    }
  }
}

/** What the view shows: `new` before the first check, `old` if the paper changed after it, and `raw` if everything is fine but there is no PDF. */
export type SubmissionStage = 'new' | 'busy' | 'found' | 'repaired' | 'raw' | 'ready' | 'old'

export function stageOf({ about, step, found, build }: SubmissionState): { stage: SubmissionStage; findings: Finding[] } {
  const kept = about?.answers.kept ?? []
  const fromBuild = build && build.stamp === about?.stamp ? build : null
  const findings = [...(found ?? []), ...(fromBuild?.findings ?? []).filter((one) => !one.stamp || !kept.includes(one.stamp))]
  if (step) return { stage: 'busy', findings }
  if (!found) return { stage: !about?.ready ? 'new' : about.ready.changed ? 'old' : 'ready', findings: [] }
  if (fromBuild?.raw && !found.length) return { stage: 'raw', findings }
  return { stage: findings.length ? 'found' : 'repaired', findings }
}
