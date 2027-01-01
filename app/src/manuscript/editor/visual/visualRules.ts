import { EditorState, Transaction, type ChangeSpec, type Extension, type TransactionSpec } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { Span } from '../latexReader.ts'
import { deliberate, latexField } from '../paperFacts.ts'
import type { Block } from './blocks.ts'
import { written } from './pieces.ts'
import { visualField, type Place, type Visual } from './visualField.ts'

export type Item = Block & { kind: 'item' }

export const placeAt = ({ places }: Visual, at: number): Place | undefined => places.find((place) => place.from <= at && place.to >= at)

/** The nearest place where the cursor can be. `way` is negative if the cursor moves back, and 0 after a click. */
export function nearestPlace({ places }: Visual, at: number, way: number): number {
  let before = -1
  for (const { from, to } of places) {
    if (from > at) return before < 0 || way > 0 || (way === 0 && from - at < at - before) ? from : before
    if (to >= at) return at
    before = to
  }
  return before < 0 ? at : before
}

const BACKSLASH_AT_END = /(?:^|[^\\])(?:\\\\)*\\$/

/** What the user writes here. Code is also the inside of the brackets of a command that is not finished. */
export function writingAt(state: EditorState, at: number): 'words' | 'formula' | 'code' {
  const visual = state.field(visualField)
  const place = placeAt(visual, at)
  if (!place) return 'words'
  if (BACKSLASH_AT_END.test(state.sliceDoc(Math.max(place.from, at - 50), at))) return 'code'
  if (!place.words) return visual.blocks[place.block].kind === 'formula' ? 'formula' : 'code'
  if (visual.pieces.some((piece) => piece.kind === 'formula' && piece.from < at && piece.to > at)) return 'formula'
  const { tokens, tokenAt } = reader(state)
  for (let number = tokenAt(place.from); tokens[number]?.from < at; number++) {
    const { kind, from, pair } = tokens[number]
    if (kind === 'open' && (pair < 0 || tokens[pair].from >= at) && !visual.pairs.some(({ open }) => open.from <= from && open.to > from)) return 'code'
  }
  return 'words'
}

function reader(state: EditorState) {
  const latex = state.field(latexField)
  return { text: latex.text, tokens: latex.tokens, tokenAt: (at: number) => latex.tokenAt(at) }
}

/** A part that is drawn as one thing, such as a label, if this place is in the middle of it */
function wholePieceAt({ pieces }: Visual, at: number): Span | undefined {
  return pieces.find((piece) => piece.from < at && piece.to > at && piece.kind !== 'style' && piece.kind !== 'formula')
}

/** The LaTeX that is not shown, if this place is in the middle of it */
function hiddenAt({ guards, blocks, pairs }: Visual, at: number): Span | undefined {
  const isAround = ({ from, to }: Span) => from < at && to > at
  const item = blocks.find((block) => block.kind === 'item' && block.from < at && block.inner.from > at)
  return guards.find(isAround) ?? pairs.flatMap(({ open, close }) => [open, close]).find(isAround) ?? (item?.kind === 'item' ? { from: item.from, to: item.inner.from } : undefined)
}

/** The cursor never stands in LaTeX that is not shown. */
const keepCursorInSight = EditorState.transactionFilter.of((tr) => {
  if (!tr.selection || tr.docChanged || tr.annotation(deliberate)) return tr
  const visual = tr.startState.field(visualField)
  const { anchor, head, from, to: end, empty } = tr.selection.main
  if (!empty) {
    const whole = { from: hiddenAt(visual, from)?.from ?? from, to: hiddenAt(visual, end)?.to ?? end }
    return whole.from === from && whole.to === end ? tr : [tr, { selection: anchor < head ? { anchor: whole.from, head: whole.to } : { anchor: whole.to, head: whole.from } }]
  }
  const way = tr.isUserEvent('select.pointer') ? 0 : head - tr.startState.selection.main.head
  const place = nearestPlace(visual, head, way)
  const whole = wholePieceAt(visual, place)
  const to = whole ? (way < 0 ? whole.from : whole.to) : place
  return to === head ? tr : [tr, { selection: { anchor: to } }]
})

const overlaps = (one: Span, two: Span) => one.from < two.to && one.to > two.from
const contains = (outer: Span, inner: Span) => outer.from <= inner.from && outer.to >= inner.to

function pointsToKeep(blocks: Block[], cut: Span): Item[] {
  const lists = new Map<number, Item[]>()
  for (const block of blocks) {
    if (block.kind !== 'item' || contains(cut, block.list)) continue
    const points = lists.get(block.list.from)
    if (points) points.push(block)
    else lists.set(block.list.from, [block])
  }
  return [...lists.values()].flatMap((points) => {
    if (points[0].from < cut.from || points[0].from >= cut.to) return []
    return points.find((point) => point.to >= cut.to) ?? points.at(-1)!
  })
}

/** The LaTeX in this part that must stay, because what belongs to it also stays. */
function keptIn(state: EditorState, cut: Span): Span[] {
  const { guards, blocks, pieces, pairs } = state.field(visualField)
  const { text, tokens, tokenAt } = reader(state)
  const isCutInside = (span: Span) => overlaps(span, cut) && !contains(cut, span) && !contains(span, cut)
  const kept: Span[] = guards.filter((guard) => overlaps(guard, cut) && !(guard.whole && contains(cut, guard.whole))).map(({ from, to }) => ({ from, to }))
  // A list that stays needs \item before its first words.
  for (const item of pointsToKeep(blocks, cut)) kept.push({ from: item.from, to: item.inner.from })
  // Code and formulas that are only partly in it stay whole.
  for (const block of blocks) if (['code', 'formula', 'note'].includes(block.kind) && isCutInside(block)) kept.push(block)
  const whole = kept.map(({ from, to }) => ({ from: text[from - 1] === '\n' ? from - 1 : from, to: text[to] === '\n' ? to + 1 : to }))
  // Headings, figures and everything else that is not text stay on lines of their own.
  for (const block of blocks) {
    if (block.kind === 'text') continue
    const end = block.kind === 'heading' ? block.inner.to + 1 : block.to
    if (block.from === cut.to && (kept.length || text[cut.from - 1] !== '\n')) whole.push({ from: cut.to - 1, to: cut.to })
    if (block.kind !== 'item' && cut.from >= end && cut.from <= block.to && cut.to > block.to) whole.push({ from: block.to, to: block.to + 1 })
  }
  for (const piece of pieces) if (piece.kind === 'formula' && isCutInside(piece)) whole.push(piece)
  if (cut.to - cut.from < 2) return whole
  for (let number = tokenAt(cut.from); tokens[number]?.from < cut.to; number++) {
    const { kind, from, to, pair } = tokens[number]
    if ((kind !== 'open' && kind !== 'close') || pair < 0 || (tokens[pair].from >= cut.from && tokens[pair].from < cut.to)) continue
    if (!pairs.some(({ open, close }) => overlaps(open, { from, to }) || overlaps(close, { from, to }))) whole.push({ from, to })
  }
  return whole
}

const without = (spans: Span[], cut: Span): Span[] => spans.flatMap(({ from, to }) => [{ from, to: Math.min(to, cut.from) }, { from: Math.max(from, cut.to), to }].filter((span) => span.from < span.to))

/** A sign such as \% in a formula, if this place is in the middle of it. Without its second half it would change the next letter. */
function signAt(state: EditorState, at: number): Span | undefined {
  const isInside = BACKSLASH_AT_END.test(state.sliceDoc(Math.max(0, at - 50), at)) && !/[A-Za-z]/.test(state.sliceDoc(at, at + 1))
  return isInside && writingAt(state, at - 1) === 'formula' ? { from: at - 1, to: at + 1 } : undefined
}

/** The chosen part with whole signs and labels at its ends. The start of a list is never the line of its first \item, but the words in it. */
function wholeParts(state: EditorState, { from, to }: Span): Span {
  if (from === to) return { from, to }
  // Two brackets with nothing between them go together.
  if (to - from === 1) {
    if (state.sliceDoc(from, to + 1) === '{}') return { from, to: to + 1 }
    if (state.sliceDoc(Math.max(0, from - 1), to) === '{}') return { from: from - 1, to }
  }
  const visual = state.field(visualField)
  const first = visual.blocks.find((block, number) => block.kind === 'item' && visual.blocks[number - 1]?.kind !== 'item' && block.from <= from && block.inner.from > from)
  const start = first?.kind === 'item' ? Math.min(first.inner.from, to) : (wholePieceAt(visual, from) ?? signAt(state, from))?.from
  return { from: start ?? from, to: (wholePieceAt(visual, to) ?? signAt(state, to))?.to ?? to }
}

/** What is really removed when the user removes this part: never a frame without its content, and never one bracket of two. */
export function cutsFor(state: EditorState, cut: Span, isReplaced: boolean): Span[] {
  const { pairs } = state.field(visualField)
  let cuts = cut.from < cut.to ? [cut] : []
  for (const kept of keptIn(state, cut)) cuts = without(cuts, kept)
  for (const { kind, open, close } of pairs) {
    const opens = cuts.some((one) => overlaps(one, open))
    const closes = cuts.some((one) => overlaps(one, close))
    const isEmptied = kind === 'style' && !isReplaced && open.to < close.from && cuts.some((one) => contains(one, { from: open.to, to: close.from }))
    if (opens || closes || isEmptied) cuts = [...without(without(cuts, open), close), open, close]
  }
  return cuts.sort((one, two) => one.from - two.from)
}

/** An empty line needs another one above and below, or the new words would belong to the next paragraph. */
function aroundNewParagraph(state: EditorState, at: number): [string, string] {
  return state.doc.lineAt(at).text.trim() || placeAt(state.field(visualField), at)?.block !== -1 ? ['', ''] : emptyLinesAround(state, { from: at, to: at })
}

/** The line ends that these lines still need above and below, to be a paragraph of their own */
export function emptyLinesAround({ doc }: EditorState, { from, to }: Span): [string, string] {
  const isFull = (number: number) => number >= 1 && number <= doc.lines && doc.line(number).text.trim() !== ''
  return [isFull(doc.lineAt(from).number - 1) ? '\n' : '', isFull(doc.lineAt(to).number + 1) ? '\n' : '']
}

const AFTER_COMMAND = /\\[A-Za-z]+\*?(?:\[[^\]\n]*\]|\{[^{}\n]*\})*$/

/** What is written for typed letters, and where the cursor goes in it */
function typedText(state: EditorState, at: number, typed: string): { text: string; cursor: number } | 'over' {
  const isOpen = typed === '{' && AFTER_COMMAND.test(state.sliceDoc(state.doc.lineAt(at).from, at))
  if (isOpen) return { text: '{}', cursor: 1 }
  const writing = writingAt(state, at)
  const isEndOfStyle = state.field(visualField).pairs.some(({ kind, close }) => kind === 'style' && close.from === at)
  if (typed === '}' && (writing !== 'words' || isEndOfStyle) && state.sliceDoc(at, at + 1) === '}') return 'over'
  // A comment or a “$” in a formula would take its end away.
  const text = writing === 'words' ? written(typed) : writing === 'formula' ? typed.replace(/[%#$]/g, '\\$&') : typed
  return { text, cursor: text.length }
}

/** The place for new words if the user types at a place in LaTeX that is not shown */
function spotFor(visual: Visual, at: number): number {
  const place = nearestPlace(visual, at, 1)
  return wholePieceAt(visual, place)?.to ?? place
}

/** Typing, deleting and pasting change only what the user sees. */
const keepLatexWhole = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || tr.annotation(deliberate) || !(tr.isUserEvent('input') || tr.isUserEvent('delete') || tr.isUserEvent('move'))) return tr
  const state = tr.startState
  const visual = state.field(visualField)
  const changes: ChangeSpec[] = []
  let cursor: { at: number; more: number } | null = null
  let isSame = true
  let over = -1
  tr.changes.iterChanges((chosenFrom, chosenTo, _from, _to, inserted) => {
    const { from, to } = wholeParts(state, { from: chosenFrom, to: chosenTo })
    const typed = inserted.toString()
    const cuts = cutsFor(state, { from, to }, typed !== '')
    const isCut = cuts.some((cut) => cut.from <= from && cut.to > from)
    const start = isCut ? Math.min(from, cuts[0].from) : from
    // New words never go behind a heading that stays on this line.
    const isEnd = from < to && !placeAt(visual, start) && (placeAt(visual, to) || (typed && state.doc.lineAt(start).from < start))
    const at = isEnd ? spotFor(visual, to) : isCut ? start : spotFor(visual, start)
    let text = typed
    let more = typed.length
    if (typed && tr.isUserEvent('input.type')) {
      const answer = typedText(state, at, typed)
      if (answer === 'over' && from === to) return void (over = from + 1)
      if (answer !== 'over') ({ text, cursor: more } = answer)
    }
    const [above, below] = text && from === to ? aroundNewParagraph(state, from) : ['', '']
    isSame &&= at === chosenFrom && to === chosenTo && text === typed && more === typed.length && !above && !below && (from === to || (cuts.length === 1 && cuts[0].from === from && cuts[0].to === to))
    for (const cut of cuts) changes.push(cut)
    if (text) changes.push({ from: at, insert: above + text + below })
    cursor = { at, more: text ? above.length + more : 0 }
  })
  if (over >= 0) return { selection: { anchor: over }, scrollIntoView: true }
  if (isSame) return tr
  if (!changes.length) return []
  const set = state.changes(changes)
  const { at, more } = cursor!
  const spec: TransactionSpec = { changes: set, selection: { anchor: set.mapPos(at, -1) + more }, effects: tr.effects, annotations: deliberate.of(true), scrollIntoView: true }
  const event = tr.annotation(Transaction.userEvent)
  return event ? { ...spec, userEvent: event } : spec
})

const LOOKS_LIKE_LATEX = /\\(?:[A-Za-z@]+|[%&#_${}])|\$[^$\n]+\$/

/** Pasted words get the signs that LaTeX needs, but pasted LaTeX stays as it is. */
export function pastedText(text: string, state: EditorState): string {
  const plain = text.replace(/\r\n?/g, '\n')
  const visual = state.field(visualField, false)
  const at = state.selection.main.from
  if (!visual || writingAt(state, at) !== 'words') return plain
  const block = visual.blocks[placeAt(visual, at)?.block ?? -1]
  const isLatex = LOOKS_LIKE_LATEX.test(plain)
  const words = isLatex ? plain : written(plain)
  const takesParagraphs = !block || block.kind === 'text'
  if (takesParagraphs && isLatex && words.includes('\\begin')) return words
  return words.trim() ? words.replace(/[ \t]*\n[ \t\n]*/g, (gap) => (takesParagraphs && gap.split('\n').length > 2 ? '\n\n' : ' ')) : words
}

export const visualRules: Extension = [keepCursorInSight, keepLatexWhole, EditorView.clipboardInputFilter.of(pastedText)]
