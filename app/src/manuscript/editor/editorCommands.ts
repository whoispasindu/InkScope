import { isolateHistory } from '@codemirror/commands'
import type { ChangeSpec, EditorState, TransactionSpec } from '@codemirror/state'
import type { Command } from '@codemirror/view'
import { figureCode } from '../paperWords.ts'
import type { Latex, Span, Token } from './latexReader.ts'
import { deliberate, factsField, isNumberIn, latexField } from './paperFacts.ts'
import { HEADINGS } from './paperIndex.ts'
import { blocksOf, type Block } from './visual/blocks.ts'
import { visualField } from './visual/visualField.ts'
import { emptyLinesAround } from './visual/visualRules.ts'

/** A kind of text that the user can choose */
export type TextLevel = 'text' | (typeof HEADINGS)[number]
export type TextStyle = 'bold' | 'italic'

const STYLES: Record<TextStyle, { write: string; names: ReadonlySet<string> }> = {
  bold: { write: '\\textbf{', names: new Set(['textbf']) },
  italic: { write: '\\emph{', names: new Set(['emph', 'textit']) },
}

/** A finished change of the toolbar. It is one step for Undo, and the rules for typing leave it as it is. */
const done = (changes: ChangeSpec, anchor?: number, head?: number): TransactionSpec => ({
  changes, ...(anchor === undefined ? {} : { selection: { anchor, head } }), userEvent: 'input.command', scrollIntoView: true, annotations: [deliberate.of(true), isolateHistory.of('full')],
})

const touches = ({ from, to }: Span, at: number) => from <= at && to >= at
const blockAt = (state: EditorState, at: number) => blocksOf(state.field(latexField)).find((block) => touches(block, at))

/** The part of a block where the author writes words, or null */
function wordsOf(block: Block): Span | null {
  if (block.kind === 'text') return block
  return block.kind === 'item' || block.kind === 'heading' || block.kind === 'figure' || block.kind === 'table' ? block.inner : null
}

const isHeading = (name: string): name is (typeof HEADINGS)[number] => (HEADINGS as readonly string[]).includes(name)

/** The kind of the text at the cursor. Null if it cannot be changed, such as in a caption. */
export function levelAt(state: EditorState): TextLevel | null {
  const block = blockAt(state, state.selection.main.head)
  if (!block || block.kind === 'text') return 'text'
  return block.kind === 'heading' && isHeading(block.level) ? block.level : null
}

/** The name of the linked number at the cursor, or empty */
export function numberAt(state: EditorState): string {
  const latex = state.field(latexField)
  const { from, to } = state.selection.main
  let number = latex.tokenAt(from + 1) - 1
  while (latex.tokens[number]?.kind === 'open' || latex.tokens[number]?.kind === 'close') number-- // From {} to its command
  const token = latex.tokens[number]
  if (token?.kind !== 'command' || !isNumberIn(state)(token.name)) return ''
  return to <= token.to + (latex.text.startsWith('{}', token.to) ? 2 : 0) ? token.name : ''
}

/** True if the cursor is in a formula, where letters are signs and not words */
export function isInFormula(state: EditorState): boolean {
  const at = state.selection.main.from
  const around = state.field(latexField).tokenAround(at)
  if (around?.kind === 'math') return at >= around.inner!.from && at <= around.inner!.to
  const block = blockAt(state, at)
  return block?.kind === 'formula' && touches(block.latex, at)
}

/** What cannot be inside \textbf{…}: half of a pair of brackets, the start of an environment, a comment. */
function cutOut(latex: Latex, token: Token, number: number, { from, to }: Span): Span | null {
  const { tokens } = latex
  if (token.kind === 'gap' || token.kind === 'comment') return token
  if (token.kind === 'command' && (token.name === 'begin' || token.name === 'end')) return { from: token.from, to: latex.argument(token)?.end ?? token.to }
  if (token.kind !== 'open' && token.kind !== 'close') return null
  const other = tokens[token.pair]
  if (other && other.from >= from && other.to <= to) return null
  const before = tokens[number - 1]
  return { from: token.kind === 'open' && before?.kind === 'command' && before.to === token.from ? before.from : token.from, to: token.to }
}

/** The chosen words, in parts that can each get a style */
function partsIn(latex: Latex, chosen: Span): Span[] {
  const parts: Span[] = []
  for (const block of blocksOf(latex)) {
    const words = wordsOf(block)
    if (!words || words.to <= chosen.from || words.from >= chosen.to) continue
    let from = Math.max(words.from, chosen.from)
    let to = Math.min(words.to, chosen.to)
    from = latex.tokenAround(from)?.from ?? from // A formula or a command stays whole.
    to = latex.tokenAround(to)?.to ?? to
    const add = (start: number, end: number) => {
      const text = latex.text.slice(start, end)
      if (text.trim()) parts.push({ from: start + text.length - text.trimStart().length, to: end - text.length + text.trimEnd().length })
    }
    let at = from
    for (let number = latex.tokenAt(from); latex.tokens[number]?.from < to; number++) {
      const out = cutOut(latex, latex.tokens[number], number, { from, to })
      if (!out) continue
      add(at, Math.max(at, out.from))
      at = Math.max(at, out.to)
    }
    add(at, Math.max(at, to))
  }
  return parts
}

/** The brackets of \textbf{…}, and the words in it */
interface Styled {
  open: Span
  inner: Span
  close: Span
}

function styledIn(latex: Latex, names: ReadonlySet<string>): Styled[] {
  return latex.tokens.flatMap((token) => {
    const inner = token.kind === 'command' && names.has(token.name) ? latex.argument(token) : null
    return inner ? [{ open: { from: token.from, to: inner.from }, inner, close: { from: inner.to, to: inner.end } }] : []
  })
}

/** Takes the style away from a part of the words in it. */
function without({ open, inner, close }: Styled, { from, to }: Span, write: string): ChangeSpec[] {
  return [from <= inner.from ? { ...open } : { from, insert: '}' }, to >= inner.to ? { ...close } : { from: to, insert: write }]
}

/** Makes the chosen words bold or italic, or normal again. Without chosen words it is for what the user types next. */
export const toggleStyle = (style: TextStyle): Command => ({ state, dispatch }) => {
  const latex = state.field(latexField)
  const { write, names } = STYLES[style]
  const { main } = state.selection
  if (isInFormula(state)) return true
  const styled = styledIn(latex, names)
  const around = ({ from, to }: Span) => styled.findLast(({ inner }) => inner.from <= from && inner.to >= to)
  if (main.empty) {
    const now = around(main)
    if (!now) dispatch(state.update(done({ from: main.head, insert: `${write}}` }, main.head + write.length)))
    else if (now.inner.from < now.inner.to && main.head === now.inner.to) dispatch(state.update(done([], now.close.to)))
    else dispatch(state.update(done([{ ...now.open }, { ...now.close }])))
    return true
  }
  const parts = partsIn(latex, main).map((part) => {
    const inside = styled.filter(({ open, close }) => open.from >= part.from && close.to <= part.to)
    let rest = part.from
    const isAll = inside.length > 0 && inside.every(({ open, close }) => {
      const isNext = !latex.text.slice(rest, open.from).trim() || open.from < rest
      rest = Math.max(rest, close.to)
      return isNext
    }) && !latex.text.slice(rest, part.to).trim()
    return { part, inside, now: around(part), isAll }
  })
  if (!parts.length) return true
  const takeAway = parts.every(({ now, isAll }) => now || isAll)
  const changes = parts.flatMap(({ part, inside, now, isAll }): ChangeSpec[] => {
    const clean = inside.flatMap(({ open, close }): ChangeSpec[] => [{ ...open }, { ...close }])
    if (takeAway) return now ? without(now, part, write) : clean
    return now || isAll ? [] : [{ from: part.from, insert: write }, ...clean, { from: part.to, insert: '}' }]
  })
  const set = state.changes(changes)
  const [from, to] = [parts[0].part.from, parts.at(-1)!.part.to]
  dispatch(state.update(done(set, set.mapPos(from, 1), set.mapPos(to, -1))))
  return true
}

/** Makes a heading of the paragraph at the cursor, or normal text of a heading. In the Code Editor it changes one line. */
export const setLevel = (level: TextLevel): Command => ({ state, dispatch }) => {
  const latex = state.field(latexField)
  const { head } = state.selection.main
  const block = blockAt(state, head)
  if (levelAt(state) === null || levelAt(state) === level) return true
  if (block?.kind === 'heading') {
    const open = { from: block.from, to: block.inner.from }
    if (level !== 'text') {
      const written = latex.text.slice(open.from, open.to)
      dispatch(state.update(done({ ...open, insert: written.replace(/\\(?:sub)*section/, `\\${level}`) })))
      return true
    }
    const [above, below] = emptyLinesAround(state, block)
    const set = state.changes([{ ...open, insert: above }, { from: block.inner.to, to: block.inner.to + 1 }, { from: block.to, insert: below }])
    dispatch(state.update(done(set, set.mapPos(Math.max(head, block.inner.from), 1))))
    return true
  }
  const line = state.doc.lineAt(head)
  const whole = state.field(visualField, false) && block ? block : line
  const text = latex.text.slice(whole.from, whole.to)
  const words = text.trim().replace(/\s*\n\s*/g, ' ')
  const isPlain = partsIn(latex, whole).length <= 1 && !latex.tokens.slice(latex.tokenAt(whole.from), latex.tokenAt(whole.to)).some(({ kind }) => kind === 'comment')
  if (!isPlain) return true
  const start = whole.from + text.length - text.trimStart().length
  const open = `\\${level}{`
  const inWords = Math.min(words.length, latex.text.slice(start, Math.max(start, head)).replace(/\s*\n\s*/g, ' ').length)
  dispatch(state.update(done({ from: whole.from, to: whole.to, insert: `${open}${words}}` }, whole.from + open.length + inWords)))
  return true
}

/** Puts a short piece of LaTeX at the cursor, such as \cite{Sun2012}. */
export const insertShort = (code: string): Command => ({ state, dispatch }) => {
  const { from, to } = state.selection.main
  dispatch(state.update(done({ from, to, insert: code }, from + code.length)))
  return true
}

/** A change that the engine worked out, such as one more key in a citation. */
export const replacePart = ({ from, to, insert }: Span & { insert: string }): Command => ({ state, dispatch }) => {
  dispatch(state.update(done({ from, to, insert }, from + insert.length)))
  return true
}

/** A sign by the name of its command. Outside of a formula it gets its own small formula. */
export const insertSign = (name: string): Command => (view) => insertShort(isInFormula(view.state) ? `\\${name} ` : `$\\${name}$`)(view)

/** LaTeX on lines of its own. “|” is the place of the cursor, and two of them are around words to type over. */
export interface Template {
  code: string
  /** True for a figure or a table: it is not a part of the paragraph before it. */
  floats: boolean
}

const LIST = (name: string): Template => ({ code: `\\begin{${name}}\n  \\item |\n\\end{${name}}`, floats: false })
/** Never empty, because LaTeX does not allow an empty formula. */
export const EQUATION: Template = { code: '\\begin{equation}\n  |x = y|\n\\end{equation}', floats: false }
export const POINTS = LIST('itemize')
export const NUMBERED = LIST('enumerate')

function freeLabel(wanted: string, state: EditorState): string {
  const { labels } = state.field(factsField)
  for (let number = 1; ; number++) {
    const label = number === 1 ? wanted : `${wanted}-${number}`
    if (!labels.includes(label)) return label
  }
}

export const tableIn = (state: EditorState): Template => ({
  code: `\\begin{table}[ht]\n  \\centering\n  \\caption{New table|}\n  \\label{${freeLabel('tab:new', state)}}\n  \\begin{tabular}{lr}\n  Name & Value \\\\ \\hline\n  A & 1 \\\\\n  B & 2 \\\\\n  \\end{tabular}\n\\end{table}`,
  floats: true,
})

/** A figure of InkScope. `name` is the name of its file in generated/figures. The cursor goes to the end of the caption. */
export const figureIn = (state: EditorState, name: string, title: string): Template => ({
  code: figureCode(name, title, freeLabel(`fig:${name}`, state)).replace(/\}(?=\n {2}\\label)/, '|}'),
  floats: true,
})

/** Where whole lines can be added: in place of an empty line, or after the text at the cursor */
function spotForLines(state: EditorState, floats: boolean): Span {
  const { head } = state.selection.main
  const line = state.doc.lineAt(head)
  if (!line.text.trim()) return line
  const block = blockAt(state, head)
  const isVisual = state.field(visualField, false)
  const at = block?.kind === 'item' && floats ? block.list.to : block && (isVisual || block.kind === 'heading') ? block.to : line.to
  const end = state.doc.lineAt(at).to
  return { from: end, to: end }
}

export const insertLines = (template: Template): Command => ({ state, dispatch }) => {
  const { from, to } = spotForLines(state, template.floats)
  const isEmptyLine = !state.doc.lineAt(from).text.trim()
  const [before, below] = template.floats ? emptyLinesAround(state, { from, to }) : ['', '']
  const above = isEmptyLine ? before : template.floats ? '\n\n' : '\n'
  const [first, chosen, last] = template.code.split('|')
  const start = from + above.length + first.length
  const insert = above + first + chosen + (last ?? '') + below
  dispatch(state.update(done({ from, to, insert }, start, last === undefined ? start : start + chosen.length)))
  return true
}
