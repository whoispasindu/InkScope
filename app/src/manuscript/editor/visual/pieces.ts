import type { Latex, Span, Token } from '../latexReader.ts'
import { NAMES, SEE_THROUGH } from './blocks.ts'

/** A part of a paragraph, a heading or a caption that looks different in print than in the text */
export type Piece = Span &
  (
    /** Not shown, such as \textbf{ and its } */
    | { kind: 'hidden' }
    | { kind: 'style'; style: 'bold' | 'italic' | 'code' | 'comment' }
    | { kind: 'number'; name: string }
    | { kind: 'formula'; latex: string; display: boolean }
    | { kind: 'source' | 'reference' | 'label'; words: string }
    /** Shown with other letters, such as \% */
    | { kind: 'letters'; letters: string }
    | { kind: 'name'; words: string }
  )

/** Two hidden pieces that only make sense together */
export interface Pair {
  /** An empty heading stays, and empty bold words go. */
  kind: 'heading' | 'style'
  open: Span
  close: Span
}

const STYLES: Record<string, 'bold' | 'italic'> = { textbf: 'bold', emph: 'italic', textit: 'italic', textsl: 'italic' }
const SOURCES = /^(?:[Cc]ite(?:p|t|alp|alt|author|year|yearpar)?|(?:paren|text|auto|foot|super|full)cite)\*?$/
const REFERENCES = new Set(['ref', 'eqref', 'autoref', 'cref', 'Cref', 'pageref', 'nameref'])
const SIGNS: Record<string, string> = { '%': '%', '&': '&', '#': '#', _: '_', $: '$', '{': '{', '}': '}', ' ': '\u00a0', ',': '\u202f', ';': '\u2004', '/': '', '-': '' }
/** Commands for one letter. A space after them belongs to the command. */
const LETTERS: Record<string, string> = {
  textbackslash: '\\', textasciitilde: '~', textasciicircum: '^', ldots: '…', dots: '…', textellipsis: '…', textendash: '–', textemdash: '—', textdegree: '°', degree: '°', textmu: 'µ', texttimes: '×', textpm: '±',
  sep: '· ', LaTeX: 'LaTeX', TeX: 'TeX', S: '§', P: '¶', copyright: '©', pounds: '£', ss: 'ß', o: 'ø', O: 'Ø', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ',
}
const ACCENTS: Record<string, string> = { '`': '\u0300', "'": '\u0301', '^': '\u0302', '~': '\u0303', '=': '\u0304', u: '\u0306', '.': '\u0307', '"': '\u0308', r: '\u030a', H: '\u030b', v: '\u030c', d: '\u0323', c: '\u0327', k: '\u0328', b: '\u0331' }
const ACCENTED = /[ ]?(?:\{\s*(?:([A-Za-z])|\\([ij])(?![A-Za-z]))\s*\}|([A-Za-z])|\\([ij])(?![A-Za-z]))/y
const WORDS: Record<string, string> = { '~': '\u00a0', '``': '“', "''": '”', '--': '–', '---': '—' }
const IN_WORDS = /~|``|''|---?|\n[ \t]*/g

const own = <T extends string>(table: Record<string, T>, name: string): T | undefined => (Object.hasOwn(table, name) ? table[name] : undefined)

/** What is special in a part of the text, in order. `isNumber` knows the linked numbers of the project. */
export function piecesOf(latex: Latex, span: Span, isNumber: (name: string) => boolean): { pieces: Piece[]; pairs: Pair[] } {
  const { text, tokens } = latex
  const pieces: Piece[] = []
  const pairs: Pair[] = []
  /** Brackets that belong to a command which is hidden */
  const done = new Set<number>()
  let at = span.from

  const words = (to: number) => {
    for (const found of text.slice(at, to).matchAll(IN_WORDS)) {
      const from = at + found.index
      pieces.push({ kind: 'letters', from, to: from + found[0].length, letters: WORDS[found[0]] ?? ' ' })
    }
  }
  const add = (piece: Piece) => {
    pieces.push(piece)
    at = piece.to
  }
  const code = ({ from, to }: Span) => add({ kind: 'style', style: 'code', from, to })

  const command = (token: Token) => {
    const { from, to, name } = token
    const written = latex.argument(token)
    const argument = written && written.end <= span.to ? written : null
    const style = own(STYLES, name)
    if (isNumber(name)) return add({ kind: 'number', name, from, to: text.startsWith('{}', to) ? to + 2 : to })
    if (style && argument) {
      const open = { from, to: argument.from }
      const close = { from: argument.to, to: argument.end }
      pairs.push({ kind: 'style', open, close })
      done.add(argument.to)
      pieces.push({ kind: 'hidden', ...close })
      if (argument.from < argument.to) pieces.push({ kind: 'style', style, from: argument.from, to: argument.to })
      return add({ kind: 'hidden', ...open })
    }
    if (argument && (SOURCES.test(name) || REFERENCES.has(name) || name === 'label')) {
      return add({ kind: name === 'label' ? 'label' : REFERENCES.has(name) ? 'reference' : 'source', words: text.slice(argument.from, argument.to), from, to: argument.end })
    }
    if (argument && (name === 'begin' || name === 'end')) {
      const environment = text.slice(argument.from, argument.to)
      const shown = name === 'begin' ? own(NAMES, environment) : undefined
      // The line after the name starts without a space.
      if (shown) return add({ kind: 'name', words: shown, from, to: Math.min(span.to, argument.end + /^[ \t]*\n?[ \t]*/.exec(text.slice(argument.end, argument.end + 80))![0].length) })
      if (SEE_THROUGH.has(environment)) return add({ kind: 'hidden', from, to: argument.end })
    }
    const letters = own(SIGNS, name)
    if (letters !== undefined) return add({ kind: 'letters', letters, from, to })
    const letter = own(LETTERS, name)
    if (letter !== undefined) {
      const after = text.startsWith('{}', to) ? to + 2 : to + /^ */.exec(text.slice(to, to + 20))![0].length
      return add({ kind: 'letters', letters: letter, from, to: Math.min(after, span.to) })
    }
    const accent = own(ACCENTS, name)
    ACCENTED.lastIndex = to
    const accented = accent ? ACCENTED.exec(text) : null
    if (accented && ACCENTED.lastIndex <= span.to) return add({ kind: 'letters', letters: ((accented[1] ?? accented[2] ?? accented[3] ?? accented[4]) + accent).normalize('NFC'), from, to: ACCENTED.lastIndex })
    code(token)
  }

  for (let number = latex.tokenAt(span.from); tokens[number]?.from < span.to; number++) {
    const token = tokens[number]
    if (token.from < at) continue
    words(token.from)
    at = token.from
    if (token.to > span.to) break
    if (token.kind === 'command') command(token)
    else if (token.kind === 'math') add({ kind: 'formula', latex: text.slice(token.inner!.from, token.inner!.to), display: token.display ?? false, from: token.from, to: token.to })
    else if (token.kind === 'comment') {
      add({ kind: 'style', style: 'comment', from: token.from, to: token.to })
      if (text[at] === '\n') at++ // A comment goes to the end of its line, so the next line stays a line of its own.
    } else if (token.kind === 'gap') at = token.to
    else if (done.has(token.from)) at = token.to
    else code(token)
  }
  words(span.to)
  return { pieces: pieces.sort((a, b) => a.from - b.from || b.to - a.to), pairs }
}

const ESCAPES: Record<string, string> = { '%': '\\%', '&': '\\&', '#': '\\#', _: '\\_', $: '\\$', '{': '\\{', '}': '\\}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '\u00a0': '~' }

/** What the user types in the text, written so that LaTeX prints exactly this. A backslash stays, because it starts a command. */
export const written = (words: string) => words.replace(/[%&#_${}~^\u00a0]/g, (letter) => ESCAPES[letter])
