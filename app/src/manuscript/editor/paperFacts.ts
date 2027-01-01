import { Annotation, Facet, StateEffect, StateField, type EditorState } from '@codemirror/state'
import type { Latex } from './latexReader.ts'
import { readLatex, type Source } from './paperIndex.ts'

/** A linked number, as the editors show it */
export interface NumberFact {
  /** In the paper now */
  value: string
  what: string
}

/** What both editors know about the whole paper */
export interface PaperFacts {
  /** By the name of the command, without the backslash */
  numbers: Record<string, NumberFact>
  /** The pictures of InkScope by the name of their file, such as generated/figures/strength.pdf. The text changes with the picture. */
  graphs: Record<string, string>
  labels: readonly string[]
  sources: readonly Source[]
  /** The sources that the text uses */
  cited: readonly Source[]
  /** False for a file such as refs.bib */
  isLatex: boolean
}

export interface PaperActions {
  /** Opens a file by the words in \input{…} or \bibliography{…}. */
  openFile: (written: string, kind: 'tex' | 'bib') => void
  /** Null if InkScope did not make this picture */
  openGraph: (picture: string) => (() => void) | null
  /** The address of a picture for <img>. It fails with a sentence for the user. */
  readPicture: (picture: string) => Promise<string>
  showCode: () => void
  say: (words: string) => void
}

const NO_FACTS: PaperFacts = { numbers: {}, graphs: {}, labels: [], sources: [], cited: [], isLatex: true }

export const setFacts = StateEffect.define<PaperFacts>()
export const factsField = StateField.define<PaperFacts>({
  create: () => NO_FACTS,
  update: (facts, change) => change.effects.reduce((now, effect) => (effect.is(setFacts) ? effect.value : now), facts),
})

export const paperActions = Facet.define<PaperActions, PaperActions>({ combine: (all) => all[0] })

/** The text of the editor, read again after each change */
export const latexField = StateField.define<Latex>({
  create: (state) => readLatex(state.doc.toString()),
  update: (latex, change) => (change.docChanged ? readLatex(change.state.doc.toString()) : latex),
})

/** For a change that knows what it does. The rules of the Visual Editor leave it as it is. */
export const deliberate = Annotation.define<boolean>()

export const isNumberIn = (state: EditorState) => {
  const { numbers } = state.field(factsField)
  return (name: string) => Object.hasOwn(numbers, name)
}
