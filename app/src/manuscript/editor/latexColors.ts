import { RangeSetBuilder, StateEffect, StateField, type EditorState, type Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import type { Latex, Span, Token } from './latexReader.ts'
import { factsField, isNumberIn, latexField } from './paperFacts.ts'

const mark = (name: string) => Decoration.mark({ class: `tex-${name}` })
const MARKS = { comment: mark('comment'), command: mark('command'), environment: mark('environment'), number: mark('number'), math: mark('math'), bracket: mark('bracket') }

function colorOf(token: Token, isNumber: (name: string) => boolean): keyof typeof MARKS | null {
  if (token.kind === 'command') return isNumber(token.name) ? 'number' : 'command'
  if (token.kind === 'open' || token.kind === 'close') return 'bracket'
  return token.kind === 'comment' || token.kind === 'math' ? token.kind : null
}

/** The colors of LaTeX code between two places */
export function colorsIn(latex: Latex, { from, to }: Span, isNumber: (name: string) => boolean): Range<Decoration>[] {
  const colors: Range<Decoration>[] = []
  let number = latex.tokenAt(from)
  if (latex.tokens[number - 1]?.to > from) number-- // A long comment or formula can start above.
  let at = from
  for (; latex.tokens[number]?.from < to; number++) {
    const token = latex.tokens[number]
    if (token.to <= at) continue
    const argument = token.kind === 'command' && (token.name === 'begin' || token.name === 'end') ? latex.argument(token) : null
    const color = argument ? 'environment' : colorOf(token, isNumber)
    at = argument?.end ?? token.to
    if (color) colors.push(MARKS[color].range(token.from, at))
  }
  return colors
}

const BIB = /^[ \t]*(@[A-Za-z]+)|^[ \t]*([A-Za-z-]+)(?=[ \t]*=)|(%.*)/gm

function bibColors(state: EditorState, from: number, to: number): Range<Decoration>[] {
  return [...state.sliceDoc(from, to).matchAll(BIB)].map((found) => {
    const words = found[1] ?? found[2] ?? found[3]
    const start = from + found.index + found[0].length - words.length
    return (found[1] ? MARKS.environment : found[2] ? MARKS.command : MARKS.comment).range(start, start + words.length)
  })
}

/** The colors of the Code Editor, only for the lines on the screen */
export const latexColors = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = colorsOnScreen(view)
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged || update.startState.field(factsField) !== update.state.field(factsField)) this.decorations = colorsOnScreen(update.view)
    }
  },
  { decorations: (plugin) => plugin.decorations },
)

function colorsOnScreen({ state, visibleRanges }: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  for (const { from, to } of visibleRanges) {
    const colors = state.field(factsField).isLatex ? colorsIn(state.field(latexField), { from, to }, isNumberIn(state)) : bibColors(state, from, to)
    for (const color of colors) builder.add(color.from, color.to, color.value)
  }
  return builder.finish()
}

/** The line of a mistake, and the words in it. Null takes the color away. */
export const setMistake = StateEffect.define<{ line: number; words: string } | null>()
const WRONG_LINE = Decoration.line({ class: 'tex-wrong-line' })
const WRONG_WORDS = Decoration.mark({ class: 'tex-wrong' })

export const mistakeField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, change) {
    marks = marks.map(change.changes)
    for (const effect of change.effects) if (effect.is(setMistake)) marks = effect.value ? mistakeIn(change.state, effect.value) : Decoration.none
    return marks
  },
  provide: (field) => EditorView.decorations.from(field),
})

function mistakeIn(state: EditorState, { line, words }: { line: number; words: string }): DecorationSet {
  if (line < 1 || line > state.doc.lines) return Decoration.none
  const { from, text } = state.doc.line(line)
  const at = words ? text.indexOf(words) : -1
  return Decoration.set([WRONG_LINE.range(from), ...(at < 0 ? [] : [WRONG_WORDS.range(from + at, from + at + words.length)])])
}
