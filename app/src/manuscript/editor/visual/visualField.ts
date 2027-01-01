import { RangeSet, StateField, type EditorState, type Range } from '@codemirror/state'
import { Decoration, EditorView, type DecorationSet, type WidgetType } from '@codemirror/view'
import type { Environment, Latex, Span } from '../latexReader.ts'
import { colorsIn } from '../latexColors.ts'
import { factsField, isNumberIn, latexField, type PaperFacts } from '../paperFacts.ts'
import { blocksOf, NAMES, type Block } from './blocks.ts'
import { formulaParts } from './mathElements.ts'
import { piecesOf, type Pair, type Piece } from './pieces.ts'
import { ButtonCard, EndOfCard, FormulaWidget, LettersWidget, NameWidget, NumberWidget, PictureWidget, PointWidget, SourcesWidget, TagWidget, WhyCode } from './widgets.ts'
import { TableWidget } from './tableWidget.ts'

/** LaTeX that the user does not see. It is only removed together with everything in `whole`, or never if that is null. */
export interface Guard extends Span {
  whole: Span | null
}

/** Where the cursor can be. In `words` the user types normal text, and not LaTeX. */
export interface Place extends Span {
  words: boolean
  /** The number of its block, or -1 for an empty line */
  block: number
}

export interface Visual {
  decorations: DecorationSet
  /** What the cursor jumps over in one step */
  atoms: RangeSet<Decoration>
  blocks: Block[]
  places: Place[]
  pieces: Piece[]
  pairs: Pair[]
  guards: Guard[]
}

const line = (name: string) => Decoration.line({ class: `visual-${name}` })
const STYLES = { bold: Decoration.mark({ class: 'visual-bold' }), italic: Decoration.mark({ class: 'visual-italic' }), code: Decoration.mark({ class: 'visual-command' }), comment: Decoration.mark({ class: 'tex-comment' }) }
const LINES = { title: line('title'), author: line('author'), place: line('place'), section: line('section'), subsection: line('subsection'), subsubsection: line('subsubsection'), note: line('note'), code: line('code'), card: line('card'), gap: line('gap'), noGap: line('gap visual-no-gap'), free: line('free') }
const HEADINGS = new Set(['section', 'subsection', 'subsubsection'])

const NAMED = new RegExp(`^\\\\begin\\{(?:${Object.keys(NAMES).join('|')})\\}\\s*`)

const touches = (span: Span, { from, to }: Span) => from <= span.to && to >= span.from
const isInside = (span: Span, { from, to }: Span) => from > span.from && to < span.to

/** What the Visual Editor shows for this text and this cursor. Only the text itself is ever changed. */
export function visualOf(state: EditorState): Visual {
  return new VisualBuilder(state).build()
}

class VisualBuilder {
  #state: EditorState
  #latex: Latex
  #facts: PaperFacts
  #values: Record<string, string>
  #isNumber: (name: string) => boolean
  #chosen: Span
  #blocks: Block[]
  /** The environments by the start of their \begin and of their \end */
  #ends = new Map<number, Environment>()
  #shown: Range<Decoration>[] = []
  #atoms: Range<Decoration>[] = []
  #places: Place[] = []
  #pieces: Piece[] = []
  #pairs: Pair[] = []
  #guards: Guard[] = []

  constructor(state: EditorState) {
    this.#state = state
    this.#latex = state.field(latexField)
    this.#facts = state.field(factsField)
    this.#values = Object.fromEntries(Object.entries(this.#facts.numbers).map(([name, { value }]) => [name, value]))
    this.#isNumber = isNumberIn(state)
    this.#chosen = state.selection.main
    this.#blocks = blocksOf(this.#latex)
    for (const environment of this.#latex.environments) {
      this.#ends.set(environment.from, environment)
      this.#ends.set(environment.body.to, environment)
    }
  }

  build(): Visual {
    this.#blocks.forEach((block, number) => {
      this.#gap(this.#blocks[number - 1], block)
      this.#block(block, number)
    })
    this.#gap(this.#blocks.at(-1), undefined)
    return {
      decorations: Decoration.set(this.#shown, true), atoms: RangeSet.of(this.#atoms, true), blocks: this.#blocks,
      places: this.#places, pieces: this.#pieces, pairs: this.#pairs, guards: this.#guards,
    }
  }

  #mark(at: number, decoration: Decoration) {
    this.#shown.push(decoration.range(this.#state.doc.lineAt(at).from))
  }

  /** Shows something else in place of this LaTeX, or nothing. */
  #replace({ from, to }: Span, widget?: WidgetType) {
    if (from >= to) return
    const range = Decoration.replace({ widget }).range(from, to)
    this.#shown.push(range)
    this.#atoms.push(range)
  }

  #hide(span: Span, whole: Span | null, widget?: WidgetType) {
    this.#replace(span, widget)
    if (span.from < span.to) this.#guards.push({ from: span.from, to: span.to, whole })
  }

  /** The same for whole lines */
  #hideLines({ from, to }: Span, whole: Span | null, widget?: WidgetType) {
    this.#guards.push({ from, to, whole })
    if (from < to) this.#shown.push(Decoration.replace({ widget, block: true }).range(from, to))
  }

  #place({ from, to }: Span, words: boolean, block: number) {
    this.#places.push({ from, to, words, block })
  }

  /** The empty lines between two blocks. They look like the space between two paragraphs. */
  #gap(before: Block | undefined, after: Block | undefined) {
    const { doc } = this.#state
    const from = before ? before.to + 1 : 0
    const to = after ? after.from - 1 : doc.length
    if (from > to) return
    const first = doc.lineAt(from).number
    const last = doc.lineAt(to).number
    const { from: start, to: end } = this.#chosen
    const now = start === end && start >= from && start <= to ? doc.lineAt(start).number : 0
    // After something that is not text, the user needs an empty line to write there.
    // Before the first point of a list LaTeX allows no words.
    const isListStart = before?.kind === 'hidden' && after?.kind === 'item' && after.list.from >= before.from && after.list.from <= before.to
    const free = isListStart ? 0 : now || (before && ['text', 'item', 'heading'].includes(before.kind) ? 0 : first)
    for (let number = first; number <= last; number++) {
      const empty = doc.line(number)
      this.#mark(empty.from, number === free ? LINES.free : number === first ? LINES.gap : LINES.noGap)
      if (number === free) this.#place(empty, true, -1)
    }
  }

  #block(block: Block, number: number) {
    switch (block.kind) {
      case 'settings': return this.#hideLines(block, null, new ButtonCard('pen', 'Settings of the paper', `lines ${this.#state.doc.lineAt(block.from).number} to ${this.#state.doc.lineAt(block.to).number}`, 'Show the code', { act: 'code' }))
      case 'hidden': return this.#hideLines(block, this.#environmentOf(block))
      case 'file': return this.#hideLines(block, block, new ButtonCard('manuscript', block.written, '', 'Open', { act: 'tex', written: block.written }))
      case 'books': return this.#hideLines(block, block, new SourcesWidget(this.#facts.cited, block.written))
      case 'heading': return this.#heading(block, number)
      case 'text': return this.#text(block, number)
      case 'item': return this.#item(block, number)
      case 'formula': return this.#formula(block, number)
      case 'figure': case 'table': return this.#card(block, number)
      case 'note': case 'code':
        this.#place(block, false, number)
        return this.#code(block)
    }
  }

  /** A hidden line such as \end{itemize} goes only with its whole environment. */
  #environmentOf({ from, to }: Span): Span | null {
    const words = this.#state.sliceDoc(from, to)
    const environment = this.#ends.get(from + words.length - words.trimStart().length)
    return environment && environment.name !== 'document' ? environment : null
  }

  #wordsStart({ from, to }: Span): number {
    const words = this.#state.sliceDoc(from, Math.min(to, from + 200))
    return from + words.length - words.trimStart().length
  }

  #text(block: Span, number: number) {
    const from = this.#wordsStart(block)
    this.#replace({ from: block.from, to: from })
    this.#inline({ from, to: block.to })
    // The cursor goes after the name “Abstract”, and not before it.
    const name = NAMED.exec(this.#latex.text.slice(from, Math.min(block.to, from + 100)))?.[0].length ?? 0
    this.#place({ from: from + name, to: block.to }, true, number)
  }

  #heading(block: Block & { kind: 'heading' }, number: number) {
    const { level, inner } = block
    const end = inner.to + (level === 'place' ? 2 : 1)
    this.#mark(block.from, LINES[level])
    const open = { from: block.from, to: inner.from }
    const close = { from: inner.to, to: end }
    if (HEADINGS.has(level)) {
      this.#pairs.push({ kind: 'heading', open, close })
      this.#replace(open)
      this.#replace(close)
    } else {
      this.#hide(open, null)
      this.#hide(close, null)
    }
    this.#inline(inner)
    this.#inline({ from: end, to: block.to })
    this.#place(inner, true, number)
  }

  #item(block: Block & { kind: 'item' }, number: number) {
    this.#shown.push(Decoration.line({ class: 'visual-item', attributes: { style: `--depth: ${block.depth}` } }).range(block.from))
    this.#replace({ from: block.from, to: block.inner.from }, new PointWidget(block.number))
    this.#inline(block.inner)
    this.#place(block.inner, true, number)
  }

  #formula(block: Block & { kind: 'formula' }, number: number) {
    const { from, to, latex } = block
    const parts = touches(block, this.#chosen) ? null : formulaParts(this.#latex.text.slice(latex.from, latex.to), this.#values, true)
    if (parts) this.#hideLines(block, block, new FormulaWidget(parts, true))
    else {
      this.#code(block)
      this.#guards.push({ from, to: latex.from, whole: block }, { from: latex.to, to, whole: block })
    }
    this.#place(latex, false, number)
  }

  #code(block: Block) {
    const { doc } = this.#state
    const name = block.kind === 'note' ? LINES.note : LINES.code
    if (block.kind !== 'note') this.#shown.push(Decoration.widget({ widget: new WhyCode(block.kind === 'code'), block: true, side: -1 }).range(block.from))
    for (let at = doc.lineAt(block.from); ; at = doc.line(at.number + 1)) {
      this.#mark(at.from, name)
      if (at.to >= block.to) break
    }
    this.#shown.push(...colorsIn(this.#latex, block, this.#isNumber))
  }

  /** A figure or a table. Its caption is normal text, and everything around it is drawn. */
  #card(block: Block & { kind: 'figure' | 'table' }, number: number) {
    const { inner, label } = block
    const content = block.kind === 'figure' ? new PictureWidget(block.picture, this.#graphOf(block.picture)) : new TableWidget(this.#latex.text, block.rows, { values: this.#values, isNumber: this.#isNumber })
    this.#mark(block.from, LINES.card)
    if (!inner) return this.#hide(block, block, new EndOfCard(content, label))
    const isAbove = block.kind === 'figure' ? this.#latex.text.lastIndexOf('\\includegraphics', inner.from) >= block.from : block.grid.to <= inner.from
    this.#hide({ from: block.from, to: inner.from }, block, isAbove ? content : undefined)
    this.#inline(inner)
    this.#hide({ from: inner.to, to: block.to }, block, new EndOfCard(isAbove ? null : content, label))
    this.#place(inner, true, number)
  }

  #graphOf(picture: string): string {
    const { graphs } = this.#facts
    return Object.hasOwn(graphs, picture) ? graphs[picture] : Object.hasOwn(graphs, `${picture}.pdf`) ? graphs[`${picture}.pdf`] : ''
  }

  #inline(span: Span) {
    if (span.from >= span.to) return
    const { pieces, pairs } = piecesOf(this.#latex, span, this.#isNumber)
    this.#pairs.push(...pairs)
    for (const found of pieces) {
      const piece: Piece = this.#isOpen(found) ? { kind: 'style', style: 'code', from: found.from, to: found.to } : found
      this.#pieces.push(piece)
      this.#piece(piece)
    }
  }

  #piece(piece: Piece) {
    switch (piece.kind) {
      case 'style': return void this.#shown.push(STYLES[piece.style].range(piece.from, piece.to))
      case 'hidden': {
        const environment = this.#ends.get(piece.from)
        return environment ? this.#hide(piece, environment) : this.#replace(piece)
      }
      case 'name': return this.#hide(piece, this.#ends.get(piece.from) ?? null, new NameWidget(piece.words))
      case 'letters': return this.#replace(piece, new LettersWidget(piece.letters))
      case 'source': case 'reference': case 'label': return this.#replace(piece, new TagWidget(piece.kind, piece.words))
      case 'number': {
        const { value, what } = this.#facts.numbers[piece.name]
        return this.#replace(piece, new NumberWidget(piece.name, value, what))
      }
      case 'formula': return this.#inlineFormula(piece)
    }
  }

  /** True while the user writes this command: inside its brackets, or right after its letters, because \o can become \omega. */
  #isOpen(piece: Piece) {
    const { kind, to } = piece
    if (kind === 'source' || kind === 'reference' || kind === 'label') return isInside(piece, this.#chosen)
    return (kind === 'letters' || kind === 'number') && this.#chosen.from === to && this.#chosen.to === to && /\\[A-Za-z]+$/.test(this.#latex.text.slice(Math.max(0, to - 50), to))
  }

  #inlineFormula(piece: Piece & { kind: 'formula' }) {
    const parts = isInside(piece, this.#chosen) ? null : formulaParts(piece.latex, this.#values, piece.display)
    if (!parts) return void this.#shown.push(STYLES.code.range(piece.from, piece.to))
    // The cursor can go into a formula with the arrow keys, so it is not an atom.
    this.#shown.push(Decoration.replace({ widget: new FormulaWidget(parts, false) }).range(piece.from, piece.to))
  }
}

export const visualField = StateField.define<Visual>({
  create: visualOf,
  update: (visual, change) => (change.docChanged || change.selection || change.startState.field(factsField) !== change.state.field(factsField) ? visualOf(change.state) : visual),
  provide: (field) => [EditorView.decorations.from(field, (visual) => visual.decorations), EditorView.atomicRanges.of((view) => view.state.field(field, false)?.atoms ?? RangeSet.empty)],
})
