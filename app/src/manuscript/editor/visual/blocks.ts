import type { Environment, Latex, Span, Token } from '../latexReader.ts'
import { commandIn } from '../paperIndex.ts'

/** A cell of a table. The words have no spaces at their ends. */
export type Cell = Span

/**
 * A part of the text that looks like one thing in print. It always covers whole lines.
 * `inner` is the text that the user can change there.
 */
export type Block = Span &
  (
    | { kind: 'settings' }
    /** Lines that mean nothing to the reader, such as \maketitle */
    | { kind: 'hidden' }
    | { kind: 'heading'; level: HeadingLevel; inner: Span }
    | { kind: 'text' }
    | { kind: 'item'; inner: Span; /** 0 for a list with points */ number: number; depth: number; list: Environment }
    | { kind: 'formula'; latex: Span }
    | { kind: 'figure'; picture: string; inner: Span | null; label: string }
    | { kind: 'table'; rows: Cell[][]; /** The environment with the cells */ grid: Span; inner: Span | null; label: string }
    | { kind: 'file'; written: string }
    | { kind: 'books'; written: string[] }
    | { kind: 'note' }
    /** InkScope cannot show it, so it stays as LaTeX. */
    | { kind: 'code' }
  )

export type HeadingLevel = 'title' | 'author' | 'place' | 'section' | 'subsection' | 'subsubsection'

const LEVELS = new Set<string>(['title', 'author', 'section', 'subsection', 'subsubsection'])
const FORMULAS = new Set(['equation', 'align', 'gather', 'multline', 'displaymath', 'eqnarray', 'math'])
const LISTS = new Set(['itemize', 'enumerate'])
/** Environments whose text is shown as always, only without \begin and \end */
export const SEE_THROUGH = new Set(['document', 'frontmatter', 'abstract', 'keyword', 'keywords', 'center', 'quote', 'quotation', ...LISTS])
/** What is shown in place of \begin{…} */
export const NAMES: Record<string, string> = { abstract: 'Abstract', keyword: 'Keywords', keywords: 'Keywords' }
const SILENT = new Set(['maketitle', 'tableofcontents', 'centering', 'newpage', 'clearpage', 'appendix', 'printbibliography', 'noindent', 'bigskip', 'medskip', 'smallskip'])
const LOADS = new Set(['input', 'include', 'subfile'])
const GRIDS = new Set(['tabular', 'tabular*', 'tabularx', 'tabulary'])
const PRINTED_RULES = /\\(?:hline|toprule|midrule|bottomrule|addlinespace|(?:cline|cmidrule)(?:\([a-z]+\))?\{[^{}\n]*\})(?:\[[^\]\n]*\])?/g

/** What a figure or a table can have around its picture or its cells, without a hint to the user */
const NOTHING_ELSE = /^\s*(?:\[[^\]\n]*\])?(?:\s|%.*|\\(?:centering|small|footnotesize|scriptsize)(?![A-Za-z])|\\(?:begin|end)\{center\})*$/

/** Cuts a text into the parts that the Visual Editor shows. Between two parts there are only empty lines. */
export function blocksOf(latex: Latex): Block[] {
  const blocks = known.get(latex) ?? new BlockReader(latex).read()
  known.set(latex, blocks)
  return blocks
}

const known = new WeakMap<Latex, Block[]>()

class BlockReader {
  #latex: Latex
  #text: string
  #blocks: Block[] = []
  #at = 0
  /** The number of the next environment */
  #environment = 0
  #lists: { list: Environment; count: number }[] = []

  constructor(latex: Latex) {
    this.#latex = latex
    this.#text = latex.text
  }

  read(): Block[] {
    const document = this.#latex.environments.find(({ name }) => name === 'document')
    const end = document ? this.#lineStart(document.body.to) : this.#text.length
    if (document) this.#readSettings(document.body.from)
    while (this.#at < end) this.#readLine(end)
    if (document) this.#add({ kind: 'hidden' }, this.#text.length)
    return this.#blocks
  }

  #add(block: BlockContent, to: number) {
    this.#blocks.push({ from: this.#at, to, ...block } as Block)
    this.#at = to + 1
  }

  #lineStart = (at: number) => this.#text.lastIndexOf('\n', at - 1) + 1

  #lineEnd(at: number): number {
    const end = this.#text.indexOf('\n', at)
    return end < 0 ? this.#text.length : end
  }

  /** The first letter of a line that is not a space */
  #wordsStart(at: number): number {
    while (this.#text[at] === ' ' || this.#text[at] === '\t') at++
    return at
  }

  #isAlone = (to: number) => /^[ \t]*(?:%.*)?$/.test(this.#text.slice(to, this.#lineEnd(to)))

  /** Everything up to \begin{document}, but the title and the authors in it can be changed. */
  #readSettings(bodyFrom: number) {
    for (let number = 0; this.#latex.tokens[number]?.from < bodyFrom; number++) {
      const token = this.#latex.tokens[number]
      if (token.kind !== 'command' || !/^(?:title|author)$/.test(token.name)) continue
      const start = this.#lineStart(token.from)
      const heading = this.#wordsStart(start) === token.from && start >= this.#at ? this.#heading(token) : null
      if (!heading) continue
      if (start > this.#at) this.#add({ kind: 'settings' }, start - 1)
      this.#add(heading.block, heading.to)
    }
    this.#add({ kind: 'settings' }, this.#lineEnd(bodyFrom))
  }

  #readLine(end: number) {
    const start = this.#wordsStart(this.#at)
    const line = this.#lineEnd(start)
    if (start === line) {
      this.#at = line + 1
      return
    }
    const token = this.#tokenHere(start)
    const found = token?.kind === 'comment' ? this.#note(end) : token?.kind === 'math' && token.display && this.#isAlone(token.to) ? { block: { kind: 'formula', latex: token.inner! } as const, to: this.#lineEnd(token.to) } : token?.kind === 'command' ? this.#command(token) : null
    if (found) this.#add(found.block, found.to)
    else this.#add({ kind: 'text' }, this.#textEnd(start, end))
  }

  #tokenHere(at: number): Token | undefined {
    const token = this.#latex.tokens[this.#latex.tokenAt(at)]
    return token?.from === at ? token : undefined
  }

  #note(end: number): Found {
    let to = this.#lineEnd(this.#at)
    while (to + 1 < end && this.#text[this.#wordsStart(to + 1)] === '%') to = this.#lineEnd(to + 1)
    return { block: { kind: 'note' }, to }
  }

  #command(token: Token): Found | null {
    const name = token.name.replace('*', '')
    const line = this.#lineEnd(token.from)
    if (name === 'begin') return this.#begin(token)
    if (name === 'end') return this.#end(token)
    if (LEVELS.has(name) || name === 'affiliation') return this.#heading(token)
    if (name === 'item') return this.#item(token)
    if (SILENT.has(name) && this.#isAlone(token.to)) return { block: { kind: 'hidden' }, to: line }
    if (LOADS.has(name) || name === 'bibliographystyle' || name === 'bibliography') {
      const argument = this.#latex.argument(token)
      if (!argument || !this.#isAlone(argument.end)) return null
      const written = this.#text.slice(argument.from, argument.to)
      if (LOADS.has(name)) return { block: { kind: 'file', written }, to: line }
      return name === 'bibliography' ? { block: { kind: 'books', written: written.split(',') }, to: line } : { block: { kind: 'hidden' }, to: line }
    }
    return null
  }

  /** The environment that starts at this \begin. Both lists have the same order, so nothing is searched twice. */
  #environmentAt(from: number): Environment | undefined {
    const all = this.#latex.environments
    while (all[this.#environment]?.from < from) this.#environment++
    return all[this.#environment]?.from === from ? all[this.#environment] : undefined
  }

  #begin(token: Token): Found | null {
    const environment = this.#environmentAt(token.from)
    if (!environment) return null
    const { name, body, to } = environment
    if (SEE_THROUGH.has(name)) {
      if (LISTS.has(name)) this.#lists.push({ list: environment, count: 0 })
      // Without words on this line there is nothing to show, but “Abstract” is shown in the line itself.
      return !Object.hasOwn(NAMES, name) && /^(?:\[[^\]\n]*\])?[ \t]*(?:%.*)?$/.test(this.#text.slice(body.from, this.#lineEnd(body.from))) ? { block: { kind: 'hidden' }, to: this.#lineEnd(body.from) } : { block: { kind: 'text' }, to: this.#textEnd(body.from, this.#lineStart(body.to)) }
    }
    const line = this.#lineEnd(to)
    if (!this.#isAlone(to)) return { block: { kind: 'code' }, to: line }
    const plain = name.replace('*', '')
    const block = FORMULAS.has(plain) ? ({ kind: 'formula', latex: body } as const) : plain === 'figure' ? this.#figure(body) : plain === 'table' ? this.#table(body) : null
    return { block: block ?? { kind: 'code' }, to: line }
  }

  #end(token: Token): Found | null {
    const argument = this.#latex.argument(token)
    const name = argument && this.#text.slice(argument.from, argument.to)
    if (!name || !SEE_THROUGH.has(name)) return null
    if (this.#lists.at(-1)?.list.body.to === token.from) this.#lists.pop()
    return this.#isAlone(argument.end) ? { block: { kind: 'hidden' }, to: this.#lineEnd(token.from) } : null
  }

  #heading(token: Token): Found | null {
    const argument = this.#latex.argument(token)
    if (!argument) return null
    const line = this.#lineEnd(argument.end)
    const rest = this.#text.slice(argument.end, line)
    if (!/^[ \t]*(?:\\label\{[^{}\n]*\})?[ \t]*(?:%.*)?$/.test(rest) || argument.to - argument.from > 2000) return null
    let { from, to } = argument
    let level = token.name.replace('*', '')
    if (level === 'affiliation') {
      const place = /^organization=\{([^{}\n]*)\}$/.exec(this.#text.slice(from, to))
      if (!place) return null
      from += 'organization={'.length
      to -= 1
      level = 'place'
    }
    return { block: { kind: 'heading', level: level as HeadingLevel, inner: { from, to } }, to: line }
  }

  #item(token: Token): Found | null {
    const now = this.#lists.at(-1)
    const from = this.#wordsStart(token.to)
    if (!now || this.#text[from] === '[') return null
    now.count++
    const to = this.#textEnd(token.to, this.#lineStart(now.list.body.to))
    return { block: { kind: 'item', inner: { from: Math.min(from, to), to }, number: now.list.name === 'enumerate' ? now.count : 0, depth: this.#lists.length, list: now.list }, to }
  }

  /** The end of a paragraph: before an empty line, or before a line that is something else. */
  #textEnd(from: number, end: number): number {
    let to = this.#lineEnd(from)
    while (to + 1 < end) {
      const start = this.#wordsStart(to + 1)
      const line = this.#lineEnd(start)
      const token = this.#tokenHere(start)
      if (start === line || token?.kind === 'comment' || (token?.kind === 'math' && token.display) || (token?.kind === 'command' && this.#startsBlock(token))) break
      to = line
    }
    return to
  }

  #startsBlock({ name: written }: Token): boolean {
    const name = written.replace('*', '')
    return name === 'begin' || name === 'end' || name === 'item' || LEVELS.has(name) || LOADS.has(name) || SILENT.has(name) || name === 'bibliography' || name === 'bibliographystyle'
  }

  /** The caption and the label of a figure or a table. Null if it has something that the user would not see. */
  #aboutFloat(body: Span, content: Span): { inner: Span | null; label: string } | null {
    let inner: Span | null = null
    let label = ''
    const known = [content]
    for (let number = this.#latex.tokenAt(body.from); this.#latex.tokens[number]?.from < body.to; number++) {
      const token = this.#latex.tokens[number]
      if (token.kind !== 'command' || (token.name !== 'caption' && token.name !== 'label')) continue
      const argument = this.#latex.argument(token)
      const isSecond = token.name === 'caption' ? inner : label
      if (!argument || isSecond || this.#text[token.to] === '[' || (token.from > content.from && token.from < content.to)) return null
      if (token.name === 'caption') inner = { from: argument.from, to: argument.to }
      else label = this.#text.slice(argument.from, argument.to)
      known.push({ from: token.from, to: argument.end })
      number = this.#latex.tokenAt(argument.end) - 1
    }
    let others = ''
    let at = body.from
    for (const { from, to } of known.sort((one, two) => one.from - two.from)) {
      others += this.#text.slice(at, from)
      at = to
    }
    return NOTHING_ELSE.test(others + this.#text.slice(at, body.to)) ? { inner, label } : null
  }

  #figure(body: Span): BlockContent | null {
    const picture = commandIn(this.#latex, body, 'includegraphics')
    const argument = picture && this.#latex.argument(picture)
    const about = argument && this.#aboutFloat(body, { from: picture.from, to: argument.end })
    return about ? { kind: 'figure', picture: this.#text.slice(argument.from, argument.to).trim(), ...about } : null
  }

  #table(body: Span): BlockContent | null {
    const grid = this.#latex.environments.slice(this.#environment).find((one) => one.from >= body.from && GRIDS.has(one.name))
    if (!grid || grid.to > body.to) return null
    const about = this.#aboutFloat(body, grid)
    const rows = about && this.#rows(grid)
    return rows && { kind: 'table', rows, grid: { from: grid.from, to: grid.to }, ...about }
  }

  /** The cells of a simple table. Null for one with joined cells or other commands that change its shape. */
  #rows(grid: Environment): Cell[][] | null {
    let from = this.#gridStart(grid)
    if (from < 0) return null
    const rows: Cell[][] = []
    let row: Cell[] = []
    let depth = 0
    const finish = (to: number) => {
      row.push(this.#cell(from, to))
      const isEmpty = row.length === 1 && row[0].from === row[0].to
      if (!isEmpty) rows.push(row)
      row = []
    }
    let number = this.#latex.tokenAt(from)
    for (let at = from; at < grid.body.to; at++) {
      while (this.#latex.tokens[number]?.to <= at) number++
      const token = this.#latex.tokens[number]
      if (token?.from === at) {
        if (token.kind === 'comment' || token.kind === 'code' || (token.kind === 'command' && ['multicolumn', 'multirow', 'begin', 'tabularnewline', 'cr'].includes(token.name))) return null
        if (token.kind === 'open') depth++
        if (token.kind === 'close') depth--
        if (token.kind === 'command' && token.name === '\\' && !depth) {
          finish(at)
          from = token.to + (/^\*?(?:\[[^\]\n]*\])?/.exec(this.#text.slice(token.to, token.to + 40))?.[0].length ?? 0)
        }
        at = Math.max(at, token.to - 1)
      } else if (this.#text[at] === '&' && !depth) {
        row.push(this.#cell(from, at))
        from = at + 1
      }
    }
    finish(grid.body.to)
    const columns = rows[0]?.length ?? 0
    return columns && rows.every((one) => one.length === columns) ? rows : null
  }

  /** Where the first cell starts, after the widths and the columns. */
  #gridStart({ name, body }: Environment): number {
    const begin = this.#latex.tokens[this.#latex.tokenAt(body.from)]
    if (!begin) return -1
    let argument = this.#latex.argument(begin, body.from)
    if (argument && name !== 'tabular') argument = this.#latex.argument(begin, argument.end)
    return argument?.end ?? -1
  }

  /** Cuts off the spaces and the lines of the table. */
  #cell(from: number, to: number): Cell {
    const written = this.#text.slice(from, to)
    let skip = 0
    PRINTED_RULES.lastIndex = 0
    for (let rule = PRINTED_RULES.exec(written); rule && !written.slice(skip, rule.index).trim(); rule = PRINTED_RULES.exec(written)) skip = rule.index + rule[0].length
    const start = from + skip + (/^\s*/.exec(written.slice(skip))![0].length)
    const words = this.#text.slice(start, to).trimEnd().length
    return { from: Math.min(start, to), to: Math.min(start, to) + words }
  }
}

type BlockContent = Block extends infer B ? (B extends Span ? Omit<B, 'from' | 'to'> : never) : never
interface Found {
  block: BlockContent
  to: number
}

