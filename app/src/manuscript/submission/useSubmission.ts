import { useEffect, useState } from 'react'
import { useApp } from '../../shared/app.ts'
import { askApp, type Changed } from '../../shared/engine.ts'
import type { Paper } from '../../shared/manuscript/paperEngine.ts'
import { useStore } from '../../shared/useStore.ts'
import type { Write } from '../editor/useWrite.ts'
import { stageOf } from './paperSubmission.ts'
import { askSubmission, type SubmissionAnswers } from './submissionEngine.ts'
import { rawName, whenWords, type Repair } from './submissionWords.ts'

export type SubmissionDialog =
  | { kind: 'raw' | 'log' }
  | { kind: 'package'; name: string }
  | { kind: 'pdf'; pdf: Uint8Array }
  | { kind: 'change'; file: string; old: string; new: string }
  | null

/** The view “Submission”: what was found, and everything that its buttons do. `onCompare` opens the window for a file that someone changed. */
export function useSubmission(write: Write | null, paper: Paper | null, isOpen: boolean, onCompare: () => void) {
  const { attempt, say, setProject, readPaper, changePaper, openPaperFile, showPaper, showLibrary, setLibraryView } = useApp()
  const store = write?.submission ?? null
  const now = useStore(store)
  const [dialog, setDialog] = useState<SubmissionDialog>(null)
  // `paper` is a new object after each change of the paper or the data, and when the user comes back from another program.
  useEffect(() => {
    if (isOpen && store && paper && !paper.problem) void store.look()
  }, [isOpen, store, paper])
  if (!write || !store || !now) return null

  const { stage, findings } = stageOf(now)
  const { about } = now
  const check = () => {
    setDialog(null)
    return store.check(Object.keys(write.facts.numbers))
  }
  const decide = (answers: Partial<SubmissionAnswers>) => void attempt(() => store.decide(answers))
  /** Runs a repair that writes in the text of the paper. */
  const change = async (ask: () => Promise<(Changed & { name: string }) | null>, done: (name: string) => string) => {
    const made = await attempt(async () => {
      if (!(await write.writing.texts.save())) throw new Error('A text of your paper is not saved yet. Open the view Write and choose first which text to keep.')
      return ask()
    })
    if (made) {
      setProject(made.project)
      say(done(made.name))
    }
    if (made !== null) readPaper() // Also after a failure, because then the files are often not the same any more.
  }
  const copied = (name: string) => `The picture is in the paper now, as ${name}. Undo takes it back.`
  const repair = (what: Repair) => {
    switch (what.do) {
      case 'open': return openPaperFile(what.place.file, what.place.line)
      case 'copy': return void change(() => askSubmission('copy_picture_in', what.place), copied)
      case 'choose': return void change(() => askApp('chooseSubmissionPicture', what.place), copied)
      case 'correct': return void change(() => askSubmission('correct_file_name', what.place), (name) => `The text says ${name} now. Undo takes it back.`)
      case 'review': return showPaper('review')
      case 'links': return showPaper('links')
      case 'write': return void changePaper('write_paper_files', {})
      case 'compare': return onCompare()
      case 'library':
        setLibraryView((view) => ({ ...view, group: 'repair', tag: '' }))
        return showLibrary()
      case 'log': return setDialog({ kind: 'log' })
      case 'answer': return decide(what.answers)
      case 'keep': return decide({ kept: [...(about?.answers.kept ?? []), what.stamp] })
      case 'download': return setDialog({ kind: 'package', name: what.name })
    }
  }
  return {
    ...now, stage, findings, dialog, setDialog, check, decide, repair,
    stop: () => store.stop(),
    putIn: (name: string, on: boolean) => {
      const others = about!.answers.put_in.filter((one) => one !== name)
      decide({ put_in: on ? [...others, name] : others })
    },
    /** Saves the ZIP that is ready, or the last checked one that made no PDF. */
    save: async (ready: boolean) => {
      setDialog(null)
      const name = ready ? about!.ready!.name : rawName(about!.name)
      const saved = await attempt(() => askApp('saveSubmission', { ready, name }))
      if (!saved) return
      say(`Saved as ${saved.name} in ${saved.folder}.`)
      void store.look()
    },
    showPdf: async () => {
      const made = await attempt(() => askApp('submissionPdf'))
      if (made) setDialog({ kind: 'pdf', pdf: made.pdf })
      else if (made === null) say('The PDF of this ZIP is not there any more. Check the paper again.')
    },
    showChange: async (file: string) => {
      const texts = await attempt(() => askSubmission('submission_change', { file }))
      if (texts) setDialog({ kind: 'change', file, ...texts })
    },
    /** Gets a missing package with the compiler of the paper, and then checks again. */
    download: async (name: string) => {
      setDialog(null)
      await write.writing.pdf.compile(true)
      const { failed, problem } = write.writing.pdf.now()
      if (failed || problem) return say(problem || 'The paper still has a mistake. Look at it in the view Write.')
      say(`${name} is on this computer now. InkScope checks the paper again.`)
      await check()
    },
    /** For the line at the bottom */
    status: stage === 'busy' ? '' : stage === 'ready' ? `Checked ${whenWords(about!.ready!.at)}` : stage === 'old' ? 'Changed after the check' : findings.length ? `${findings.length} ${findings.length === 1 ? 'point' : 'points'} left` : 'Not checked yet',
  }
}

export type OpenSubmission = NonNullable<ReturnType<typeof useSubmission>>
