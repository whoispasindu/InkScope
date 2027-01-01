import { deleteCharBackward, deleteCharForward, insertNewlineAndIndent } from '@codemirror/commands'
import { Prec, type ChangeSpec, type EditorState, type Extension } from '@codemirror/state'
import { keymap, type Command, type EditorView } from '@codemirror/view'
import { deliberate, latexField } from '../paperFacts.ts'
import type { Block } from './blocks.ts'
import { visualField, type Visual } from './visualField.ts'
import { nearestPlace, placeAt, type Item } from './visualRules.ts'


const hasWords = (block: Block | undefined) => block?.kind === 'text' || block?.kind === 'item'
const isSeen = ({ kind }: Block) => kind !== 'hidden' && kind !== 'settings'

/** True for a paragraph that can be joined with the words before it. “Abstract” starts something new. */
function isPlainText(state: EditorState, { blocks, places }: Visual, number: number): boolean {
  const block = blocks[number]
  const place = places.find((one) => one.block === number)
  return block?.kind === 'text' && place !== undefined && !state.sliceDoc(block.from, place.from).trim()
}

function change(view: EditorView, changes: ChangeSpec, cursor: number, userEvent: string): true {
  view.dispatch({ changes, selection: { anchor: cursor }, annotations: deliberate.of(true), userEvent, scrollIntoView: true })
  return true
}

function moveTo(view: EditorView, anchor: number, head = anchor): true {
  view.dispatch({ selection: { anchor, head }, annotations: deliberate.of(true), scrollIntoView: true })
  return true
}

/** Goes over brackets that are not shown, so Backspace removes the letter before the cursor. */
function overHidden({ pairs }: Visual, at: number, way: 'back' | 'on'): number {
  for (let isMoved = true; isMoved; ) {
    isMoved = false
    for (const { kind, open, close } of pairs) {
      if (kind !== 'style') continue
      for (const bracket of [open, close]) {
        if (way === 'back' ? bracket.to !== at : bracket.from !== at) continue
        at = way === 'back' ? bracket.from : bracket.to
        isMoved = true
      }
    }
  }
  return at
}

/** The blocks before and after the cursor on an empty line */
function around({ blocks }: Visual, at: number): { before: number; after: number } {
  const after = blocks.findIndex((block) => block.from > at)
  return { before: (after < 0 ? blocks.length : after) - 1, after: after < 0 ? blocks.length : after }
}

/** Backspace before everything that is not text chooses it. The next Backspace removes it. */
function chooseOrMove(view: EditorView, visual: Visual, number: number, way: 1 | -1): true {
  let next = number
  while (visual.blocks[next] && !isSeen(visual.blocks[next])) next += way
  const block = visual.blocks[next]
  if (!block) return true
  if (['figure', 'table', 'formula', 'file', 'books', 'code', 'note'].includes(block.kind)) return moveTo(view, block.from, block.to)
  return moveTo(view, nearestPlace(visual, way < 0 ? block.to : block.from, way))
}

/** Backspace at the start of a list item: it goes to the item before, or out of the list. */
function removePoint(view: EditorView, visual: Visual, item: Item, number: number): true {
  const before = visual.blocks[number - 1]
  if (before?.kind === 'item') return change(view, { from: before.to, to: item.inner.from, insert: '\n' }, before.to + 1, 'delete.backward')
  const { list } = item
  const words = view.state.sliceDoc(item.inner.from, item.inner.to)
  const next = visual.blocks[number + 1]
  const isOnly = !next || next.from >= list.body.to
  const isLong = !isOnly && next.kind !== 'item' // It has more paragraphs, so they cannot stay in the list without it.
  if (isLong || (before && before.from > list.from)) return chooseOrMove(view, visual, number - 1, -1)
  const start = view.state.doc.lineAt(list.from).from
  const changes = isOnly ? { from: start, to: list.to, insert: words } : [{ from: start, insert: `${words}\n\n` }, { from: item.from, to: item.to + 1 }]
  return change(view, changes, start, 'delete.backward')
}

const backspace: Command = (view) => {
  const { state } = view
  const visual = state.field(visualField)
  const { main } = state.selection
  if (!main.empty) return deleteCharBackward(view)
  const at = overHidden(visual, main.head, 'back')
  const place = placeAt(visual, at)
  if (!place) return deleteCharBackward(view)
  if (at > place.from) {
    if (at !== main.head) moveTo(view, at)
    return deleteCharBackward(view)
  }
  if (place.block < 0) {
    const { before, after } = around(visual, at)
    const [above, below] = [visual.blocks[before], visual.blocks[after]]
    if (!above || !(hasWords(above) || above.kind === 'heading')) return chooseOrMove(view, visual, before, -1)
    const cursor = nearestPlace(visual, above.to, -1)
    return change(view, { from: above.to, to: below ? below.from : at, insert: below ? '\n\n' : '' }, cursor, 'delete.backward')
  }
  const block = visual.blocks[place.block]
  if (block.kind === 'item') return removePoint(view, visual, block, place.block)
  if (block.kind === 'heading' && visual.pairs.some(({ kind, open }) => kind === 'heading' && open.to === at)) return deleteCharBackward(view)
  const before = visual.blocks[place.block - 1]
  if (isPlainText(state, visual, place.block) && hasWords(before)) return change(view, { from: before.to, to: at, insert: '\n' }, before.to + 1, 'delete.backward')
  return before && block.kind === 'text' ? chooseOrMove(view, visual, place.block - 1, -1) : true
}

const deleteOn: Command = (view) => {
  const { state } = view
  const visual = state.field(visualField)
  const { main } = state.selection
  if (!main.empty) return deleteCharForward(view)
  const at = overHidden(visual, main.head, 'on')
  const place = placeAt(visual, at)
  if (!place || at < place.to) {
    if (at !== main.head) moveTo(view, at)
    return deleteCharForward(view)
  }
  const number = place.block < 0 ? around(visual, at).before : place.block
  const after = visual.blocks[number + 1]
  if (place.block >= 0 && hasWords(visual.blocks[number]) && isPlainText(state, visual, number + 1)) return change(view, { from: at, to: after.from, insert: '\n' }, at, 'delete.forward')
  return after ? chooseOrMove(view, visual, number + 1, 1) : true
}

/** The brackets of bold and italic words around the cursor. Both parts of a cut text need them. */
function stylesAt(state: EditorState, at: number): { close: string; open: string } {
  const inside = state.field(visualField).pairs.filter(({ kind, open, close }) => kind === 'style' && open.to <= at && close.from >= at)
  return { close: '}'.repeat(inside.length), open: inside.map(({ open }) => state.sliceDoc(open.from, open.to)).join('') }
}

function splitAt(view: EditorView, at: number, between: string, end: number): true {
  const { state } = view
  const { close, open } = stylesAt(state, at)
  const skip = at < end ? /^[ \t]*/.exec(state.sliceDoc(at, Math.min(end, at + 100)))![0].length : 0
  return change(view, { from: at, to: at + skip, insert: close + between + open }, at + close.length + between.length + open.length, 'input')
}

const enter: Command = (view) => {
  const { state } = view
  if (!state.selection.main.empty) view.dispatch(state.replaceSelection(''), { userEvent: 'delete.selection' })
  const visual = view.state.field(visualField)
  const typed = view.state.selection.main.head
  const at = overHidden(visual, overHidden(visual, typed, 'back'), 'back')
  const place = placeAt(visual, at)
  if (!place || (!place.words && place.block >= 0)) return insertNewlineAndIndent(view)
  if (place.block < 0) return true
  const formula = visual.pieces.find((piece) => piece.kind === 'formula' && piece.from < at && piece.to > at)
  if (formula) return moveTo(view, formula.to)
  const block = visual.blocks[place.block]
  if (block.kind === 'text') return at === place.from ? change(view, { from: at, insert: '\n\n' }, at, 'input') : splitAt(view, at, '\n\n', place.to)
  if (block.kind === 'item') return nextPoint(view, visual, block, place.block, at)
  if (block.kind === 'heading' && at === place.from && at < place.to) return change(view, { from: block.from, insert: '\n\n' }, block.from, 'input')
  return change(view, { from: block.to, insert: '\n\n' }, block.to + 2, 'input')
}

/** Enter in a list makes the next point. In an empty last point it ends the list. */
function nextPoint(view: EditorView, visual: Visual, item: Item, number: number, at: number): true {
  const { text } = view.state.field(latexField)
  if (item.inner.from < item.inner.to) return splitAt(view, at, `\n${/^[ \t]*/.exec(text.slice(item.from, item.from + 100))![0]}\\item `, item.inner.to)
  const next = visual.blocks[number + 1]
  if (next && next.from < item.list.body.to) return true
  const end = view.state.doc.lineAt(item.list.to).to
  const isOnly = visual.blocks[number - 1]?.from <= item.list.from
  const from = isOnly ? view.state.doc.lineAt(item.list.from).from : item.from
  if (isOnly) return change(view, { from, to: end }, from, 'input')
  return change(view, [{ from: item.from, to: Math.min(item.to + 1, end) }, { from: end, insert: '\n\n' }], end - (Math.min(item.to + 1, end) - item.from) + 2, 'input')
}

export const visualKeys: Extension = Prec.high(
  keymap.of([
    { key: 'Backspace', run: backspace, shift: backspace },
    { key: 'Delete', run: deleteOn },
    { key: 'Enter', run: enter, shift: enter },
  ]),
)
