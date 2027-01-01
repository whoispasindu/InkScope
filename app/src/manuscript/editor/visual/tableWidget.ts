import { redo, undo } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { isCommand } from '../../../shared/text.ts'
import { Latex, type Span } from '../latexReader.ts'
import { deliberate, latexField } from '../paperFacts.ts'
import { blocksOf, type Cell } from './blocks.ts'
import { drawFormula, formulaParts } from './mathElements.ts'
import { piecesOf } from './pieces.ts'
import { Drawn, LettersWidget, part, TagWidget } from './widgets.ts'

interface Words {
  values: Record<string, string>
  isNumber: (name: string) => boolean
}

/** Draws a short piece of LaTeX that is not in the text of the editor. */
function drawWords(latex: Latex, span: Span, words: Words): (Node | string)[] {
  const drawn: (Node | string)[] = []
  let at = span.from
  for (const piece of piecesOf(latex, span, words.isNumber).pieces) {
    if (piece.from < at) continue // Inside bold or italic words, which draw it themselves
    drawn.push(latex.text.slice(at, piece.from))
    at = piece.to
    const written = latex.text.slice(piece.from, piece.to)
    if (piece.kind === 'letters') drawn.push(new LettersWidget(piece.letters).toDOM())
    else if (piece.kind === 'number') drawn.push(part('span', 'visual-number', words.values[piece.name] || written))
    else if (piece.kind === 'source' || piece.kind === 'reference' || piece.kind === 'label') drawn.push(new TagWidget(piece.kind, piece.words).toDOM())
    else if (piece.kind === 'style' && (piece.style === 'bold' || piece.style === 'italic')) drawn.push(part(piece.style === 'bold' ? 'strong' : 'em', '', ...drawWords(latex, piece, words)))
    else if (piece.kind === 'formula') {
      const parts = formulaParts(piece.latex, words.values, piece.display)
      drawn.push(parts ? drawFormula(parts) : part('span', 'visual-command', written))
    } else if (piece.kind !== 'hidden') drawn.push(part('span', 'visual-command', written))
  }
  return [...drawn, latex.text.slice(at, span.to)]
}

/** Typed signs that would start another cell or a comment get a backslash. */
export const cellText = (typed: string) => typed.replace(/\\[^]|[&%#\n]/g, (sign) => (sign.length > 1 ? sign : sign === '\n' ? ' ' : `\\${sign}`))

/** False while a bracket or a formula is still open, because it would take the next cells into it. */
export function isWholeCell(text: string): boolean {
  const { tokens } = new Latex(text)
  let rest = ''
  let at = 0
  for (const token of tokens) {
    if ((token.kind === 'open' || token.kind === 'close') && token.pair < 0) return false
    if (token.kind !== 'math' && token.kind !== 'command') continue
    rest += text.slice(at, token.from)
    at = token.to
  }
  return !(rest + text.slice(at)).includes('$') && !/(?:^|[^\\])(?:\\\\)*\\$/.test(text)
}

const closeCell = (text: string) => (isWholeCell(text) ? text : text.replace(/\\[^]|[{}$\\]/g, (sign) => (sign.length > 1 ? sign : sign === '\\' ? '' : `\\${sign}`)))

/** The cells of a table. A click shows the LaTeX of one cell, and typing changes only this cell in the text. */
export class TableWidget extends Drawn {
  readonly cells: string[][]
  readonly words: Words

  constructor(text: string, rows: Cell[][], words: Words) {
    const cells = rows.map((row) => row.map(({ from, to }) => text.slice(from, to)))
    const written = cells.flat().join(' ')
    super(cells, Object.entries(words.values).filter(([name]) => written.includes(`\\${name}`)))
    this.cells = cells
    this.words = words
  }

  toDOM(view: EditorView) {
    const rows = this.cells.map((row, rowNumber) => part('tr', '', ...row.map((cell, column) => part('td', '', this.#drawCell(view, cell, rowNumber, column)))))
    return part('table', 'visual-table', part('tbody', '', ...rows))
  }

  /** Changes only the cells that are different, so the cell where the user types keeps its cursor. */
  updateDOM(drawn: HTMLElement, view: EditorView, before: this) {
    if (this.cells.length !== before.cells.length || this.cells[0].length !== before.cells[0].length) return false
    const table = drawn as HTMLTableElement
    this.cells.forEach((row, rowNumber) => row.forEach((cell, column) => {
      const place = table.rows[rowNumber].cells[column]
      const field = place.firstElementChild
      if (!(field instanceof HTMLInputElement)) place.replaceChildren(this.#drawCell(view, cell, rowNumber, column))
      else if (field.value.trim() !== cell && isWholeCell(field.value)) field.value = cell // After an undo
    }))
    return true
  }

  #drawCell(view: EditorView, text: string, row: number, column: number): HTMLElement {
    const latex = new Latex(text)
    const drawn = part('div', 'visual-cell', ...drawWords(latex, { from: 0, to: text.length }, this.words))
    drawn.tabIndex = 0
    drawn.setAttribute('role', 'button')
    drawn.setAttribute('aria-label', `Change the cell in row ${row + 1}, column ${column + 1}: ${text || 'empty'}`)
    drawn.addEventListener('focus', () => this.#edit(view, drawn, row, column))
    return drawn
  }

  #edit(view: EditorView, drawn: HTMLElement, row: number, column: number) {
    const field = part('input', 'visual-cell')
    field.value = cellIn(view, drawn, row, column)?.text ?? ''
    field.spellcheck = false
    field.setAttribute('aria-label', `Row ${row + 1}, column ${column + 1}`)
    const save = (text: string) => {
      const cell = cellIn(view, field, row, column)
      if (cell && cell.text !== text.trim()) view.dispatch({ changes: { from: cell.from, to: cell.to, insert: text.trim() }, annotations: deliberate.of(true), userEvent: 'input.cell' })
    }
    field.addEventListener('input', () => {
      const safe = cellText(field.value)
      if (safe !== field.value) {
        const at = (field.selectionStart ?? safe.length) + safe.length - field.value.length
        field.value = safe
        field.setSelectionRange(at, at)
      }
      if (isWholeCell(safe)) save(safe)
    })
    field.addEventListener('blur', () => {
      const text = closeCell(cellText(field.value)).trim()
      save(text)
      if (field.isConnected) field.replaceWith(this.#drawCell(view, text, row, column))
    })
    field.addEventListener('keydown', (event) => {
      const letter = event.key.toLowerCase()
      if (event.key === 'Escape') view.focus()
      else if (event.key === 'Enter') {
        const below = field.closest('table')?.rows[row + 1]?.cells[column].firstElementChild as HTMLElement | undefined
        if (below) below.focus()
        else view.focus()
      } else if (isCommand(event) && (letter === 'z' || letter === 'y')) (letter === 'y' || event.shiftKey ? redo : undo)(view)
      else return
      event.preventDefault()
      event.stopPropagation()
    })
    drawn.replaceWith(field)
    field.focus()
    field.select()
  }
}

/** Where a cell is in the text now. The text above may have changed since the table was drawn. */
function cellIn(view: EditorView, drawn: HTMLElement, row: number, column: number): (Span & { text: string }) | null {
  const at = view.posAtDOM(drawn.closest('table')!)
  const latex = view.state.field(latexField)
  const table = blocksOf(latex).find((block) => block.from <= at && block.to >= at)
  const cell = table?.kind === 'table' ? table.rows[row]?.[column] : undefined
  return cell ? { ...cell, text: latex.text.slice(cell.from, cell.to) } : null
}
