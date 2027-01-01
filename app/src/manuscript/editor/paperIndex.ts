import { Latex, type Span, type Token } from './latexReader.ts'

/** A file with its text, as this module needs it */
export interface NamedText {
  name: string
  text: string
}

/** A heading, a figure or a table in the outline of the paper */
export interface OutlinePart {
  kind: 'heading' | 'figure' | 'table'
  title: string
  /** 0 for a section, 1 for a subsection */
  depth: number
  file: string
  line: number
}

/** A place in a file */
export interface TextPlace extends Span {
  file: string
  line: number
  /** The whole line, without spaces at its ends */
  words: string
}

/** An entry of a .bib file */
export interface Source {
  key: string
  author: string
  title: string
  /** Journal, book or publisher */
  where: string
  year: string
}

export const HEADINGS = ['section', 'subsection', 'subsubsection'] as const
const DEPTHS: Record<string, number> = { part: 0, chapter: 0, section: 0, subsection: 1, subsubsection: 2 }
const LOADS = new Set(['input', 'include', 'subfile'])
const DEEPEST = 20
const MOST_PARTS = 2000

const kept = new Map<string, Latex>()
const MOST_KEPT = 60

/** Reads a text, or takes the answer from the last time. */
export function readLatex(text: string): Latex {
  const known = kept.get(text)
  const latex = known ?? new Latex(text)
  kept.delete(text)
  kept.set(text, latex)
  if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value!)
  return latex
}

export function lineOf(text: string, position: number): number {
  let line = 1
  for (let at = text.indexOf('\n'); at >= 0 && at < position; at = text.indexOf('\n', at + 1)) line++
  return line
}

/** The start of a line that the user knows by its number */
export function lineStart(text: string, line: number): number {
  let at = 0
  for (let number = 1; number < line; number++) {
    const end = text.indexOf('\n', at)
    if (end < 0) break
    at = end + 1
  }
  return at
}

const SIGNS: Record<string, string> = { '%': '%', '&': '&', '#': '#', _: '_', $: '$', '{': '{', '}': '}', ',': ' ', ' ': ' ', '\\': ' ', ldots: '…', dots: '…', textendash: '–', textemdash: '—' }

/** The words of a piece of LaTeX, for a list. `values` are the linked numbers by their name. */
export function plainWords(latex: Latex, span: Span, values: Record<string, string> = {}): string {
  let words = ''
  let at = span.from
  for (let number = latex.tokenAt(span.from); number < latex.tokens.length; number++) {
    const token = latex.tokens[number]
    if (token.from >= span.to) break
    words += latex.text.slice(at, token.from)
    at = token.to
    if (token.kind === 'math') words += latex.text.slice(token.inner!.from, token.inner!.to)
    else if (token.kind === 'gap') words += ' '
    else if (token.kind === 'command') words += Object.hasOwn(values, token.name) ? values[token.name] : (Object.hasOwn(SIGNS, token.name) ? SIGNS[token.name] : '')
    if (token.kind === 'command' && (token.name === 'label' || token.name === 'footnote')) {
      const argument = latex.argument(token)
      if (argument) {
        at = argument.end
        number = latex.tokenAt(at) - 1
      }
    }
  }
  return (words + latex.text.slice(at, Math.max(at, span.to))).replaceAll('~', ' ').replace(/\s+/g, ' ').trim()
}

/** “sections/results” is written from the folder of the main file, and .tex can be left out. */
export function loadedFile(written: string, main: string, names: ReadonlySet<string>): string | null {
  const folder = main.includes('/') ? main.slice(0, main.lastIndexOf('/') + 1) : ''
  const parts: string[] = []
  for (const part of (folder + written.trim().replace(/^"|"$/g, '')).split('/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  const name = parts.join('/')
  return names.has(`${name}.tex`) ? `${name}.tex` : names.has(name) ? name : null
}

/** The headings, figures and tables, in the order of the finished paper */
export function outlineOf(files: readonly NamedText[], main: string, values: Record<string, string> = {}): OutlinePart[] {
  const texts = new Map(files.map((file) => [file.name, file.text]))
  const names = new Set(texts.keys())
  const parts: OutlinePart[] = []
  const read = (file: string, open: string[]) => {
    const latex = readLatex(texts.get(file)!)
    const floats = new Map(latex.environments.filter(({ name }) => /^(figure|table)\*?$/.test(name)).map((float) => [float.from, float]))
    const line = lineCounter(latex.text)
    for (const token of latex.tokens) {
      if (parts.length >= MOST_PARTS) return
      if (token.kind !== 'command') continue
      const name = token.name.replace('*', '')
      const float = floats.get(token.from)
      if (float) {
        const kind = float.name.startsWith('figure') ? 'figure' : 'table'
        parts.push({ kind, title: captionIn(latex, float.body, values) || (kind === 'figure' ? 'Figure' : 'Table'), depth: 1, file, line: line(token.from) })
      } else if (Object.hasOwn(DEPTHS, name)) {
        const argument = latex.argument(token)
        if (argument) parts.push({ kind: 'heading', title: plainWords(latex, argument, values) || 'Without a name', depth: DEPTHS[name], file, line: line(token.from) })
      } else if (LOADS.has(name) && open.length < DEEPEST) {
        const argument = latex.argument(token)
        const next = argument && loadedFile(latex.text.slice(argument.from, argument.to), main, names)
        if (next && !open.includes(next)) read(next, [...open, next])
      }
    }
  }
  if (names.has(main)) read(main, [main])
  return parts
}

/** Counts the lines only forward, so a long file is not read again for each heading. */
function lineCounter(text: string) {
  let line = 1
  let at = 0
  return (position: number) => {
    for (let end = text.indexOf('\n', at); end >= 0 && end < position; end = text.indexOf('\n', at)) {
      line++
      at = end + 1
    }
    return line
  }
}

/** The command with this name inside a part of the text */
export function commandIn(latex: Latex, span: Span, name: string): Token | undefined {
  for (let number = latex.tokenAt(span.from); latex.tokens[number]?.from < span.to; number++) {
    const token = latex.tokens[number]
    if (token.kind === 'command' && token.name === name) return token
  }
  return undefined
}

/** The first sentence of the caption */
function captionIn(latex: Latex, span: Span, values: Record<string, string>): string {
  const caption = commandIn(latex, span, 'caption')
  const argument = caption && latex.argument(caption)
  return argument ? plainWords(latex, argument, values).split(/\.(?:\s|$)|\s\(/)[0] : ''
}

/** Every \label{…} of the paper */
export function labelsOf(files: readonly NamedText[]): string[] {
  const labels = new Set<string>()
  for (const { name, text } of files) {
    if (!name.endsWith('.tex')) continue
    const latex = readLatex(text)
    for (const token of latex.tokens) {
      const argument = token.kind === 'command' && token.name === 'label' ? latex.argument(token) : null
      const label = argument ? text.slice(argument.from, argument.to).trim() : ''
      if (label) labels.add(label)
    }
  }
  return [...labels]
}

/** Letters between \cite and the cursor */
const LONGEST_CITATION = 3000
const CITES = /^(?:no|[Cc]|paren|text|auto|foot|super|full)?cite[a-z]*\*?$/

/** One key in a \cite{…}. `from` and `to` are around the key. */
export interface CitedKey extends Span {
  key: string
  file: string
  line: number
}

/** The brackets with the keys. \citep[see][p. 3]{…} has two options before them. */
const citeArgument = (latex: Latex, token: Token) => (token.kind === 'command' && CITES.test(token.name) ? latex.argument(token, token.to, 2) : null)

/** The keys of this command with their places, or nothing if it is no citation */
function keysOf(latex: Latex, token: Token): (Span & { key: string })[] {
  const argument = citeArgument(latex, token)
  if (!argument) return []
  const keys: (Span & { key: string })[] = []
  let at = argument.from
  for (const part of latex.text.slice(argument.from, argument.to).split(',')) {
    const key = part.trim()
    const from = at + part.length - part.trimStart().length
    if (key) keys.push({ key, from, to: from + key.length })
    at += part.length + 1
  }
  return keys
}

/** Every citation of the text, in the order of the files. The key “*” means every source. */
export function citationsOf(files: readonly NamedText[]): CitedKey[] {
  return files.flatMap(({ name: file, text }) => {
    if (!file.endsWith('.tex')) return []
    const latex = readLatex(text)
    const line = lineCounter(text)
    return latex.tokens.flatMap((token) => keysOf(latex, token).map((cited) => ({ ...cited, file, line: line(token.from) })))
  })
}

/** How often each key is cited */
export function countKeys(citations: readonly CitedKey[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const { key } of citations) counts.set(key, (counts.get(key) ?? 0) + 1)
  return counts
}

/** The key at the cursor. Between two keys it is the one before. Null outside of a citation */
export function citationAt(latex: Latex, at: number): (Span & { key: string }) | null {
  for (let number = latex.tokenAt(at + 1) - 1; number >= 0; number--) {
    const token = latex.tokens[number]
    const keys = keysOf(latex, token)
    if (keys.length) return at <= citeArgument(latex, token)!.end ? (keys.findLast(({ from }) => from <= at) ?? keys[0]) : null
    if (token.kind === 'gap' || token.to < at - LONGEST_CITATION) return null
  }
  return null
}

/** Every place where a command such as \meanA is used */
export function usesOf(command: string, files: readonly NamedText[]): TextPlace[] {
  return files.flatMap(({ name: file, text }) => {
    if (!file.endsWith('.tex') || !text.includes(`\\${command}`)) return []
    const line = lineCounter(text)
    return readLatex(text).tokens.filter((token) => token.kind === 'command' && token.name === command).map((token) => placeAt(file, text, token, line(token.from)))
  })
}

function placeAt(file: string, text: string, { from, to }: Span, line: number): TextPlace {
  const start = text.lastIndexOf('\n', from - 1) + 1
  const end = text.indexOf('\n', from)
  return { file, from, to, line, words: text.slice(start, end < 0 ? undefined : end).trim() }
}

/** Words in all files, without a difference between upper and lower case. `more` counts the places that are left out. */
export function findInFiles(words: string, files: readonly NamedText[], most = 200): { places: TextPlace[]; more: number } {
  const places: TextPlace[] = []
  let more = 0
  if (!words) return { places, more }
  const wanted = new RegExp(words.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`), 'gi')
  for (const { name, text } of files) {
    const line = lineCounter(text)
    for (const found of text.matchAll(wanted)) {
      if (places.length < most) places.push(placeAt(name, text, { from: found.index, to: found.index + found[0].length }, line(found.index)))
      else more++
    }
  }
  return { places, more }
}

const ENTRY = /@([A-Za-z]+)[ \t]*[{(]\s*([^\s,{}()"]{1,200})\s*,/g
const NOT_A_SOURCE = new Set(['string', 'preamble', 'comment'])

/** The entries of a .bib file */
export function sourcesOf(text: string): Source[] {
  const sources: Source[] = []
  for (const found of text.matchAll(ENTRY)) {
    const lineBefore = text.slice(text.lastIndexOf('\n', found.index) + 1, found.index)
    if (NOT_A_SOURCE.has(found[1].toLowerCase()) || lineBefore.includes('%')) continue
    const fields = fieldsFrom(text, found.index + found[0].length)
    const field = (...names: string[]) => names.map((name) => fields.get(name)).find(Boolean) ?? ''
    sources.push({ key: found[2], author: field('author', 'editor'), title: field('title'), where: field('journal', 'journaltitle', 'booktitle', 'publisher', 'school', 'institution'), year: field('year', 'date').slice(0, 4) })
  }
  return sources
}

/** Reads `name = {value},` until the bracket of the entry closes. */
function fieldsFrom(text: string, from: number): Map<string, string> {
  const fields = new Map<string, string>()
  const name = /\s*([A-Za-z-]+)\s*=\s*/y
  for (let at = from; ;) {
    name.lastIndex = at
    const found = name.exec(text)
    if (!found) return fields
    const start = name.lastIndex
    const end = endOfValue(text, start)
    const value = text.slice(start, end).trim().replace(/^[{"]|[}"]$/g, '')
    const key = found[1].toLowerCase()
    if (!fields.has(key)) fields.set(key, plainWords(new Latex(value), { from: 0, to: value.length }))
    if (text[end] !== ',') return fields
    at = end + 1
  }
}

function endOfValue(text: string, from: number): number {
  let depth = 0
  let quoted = false
  for (let at = from; at < text.length; at++) {
    const letter = text[at]
    if (letter === '\\') at++
    else if (letter === '"' && !depth) quoted = !quoted
    else if (letter === '{') depth++
    else if (letter === '}' && --depth < 0) return at
    else if (letter === ',' && !depth && !quoted) return at
  }
  return text.length
}
