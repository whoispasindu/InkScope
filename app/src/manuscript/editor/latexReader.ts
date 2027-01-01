/** Something in a LaTeX text that is not plain words. All positions count letters from the start of the text. */
export interface Token {
  /** `gap` is the end of a paragraph, `code` is text that LaTeX prints as it is. */
  kind: 'comment' | 'command' | 'open' | 'close' | 'math' | 'gap' | 'code'
  from: number
  to: number
  /** Of a command, without the backslash */
  name: string
  /** The number of the other bracket, or -1 */
  pair: number
  /** The formula without its signs. Only for math */
  inner?: Span
  /** True for a formula on a line of its own, such as \[ x \] */
  display?: boolean
}

export interface Span {
  from: number
  to: number
}

/** \begin{name} … \end{name} */
export interface Environment extends Span {
  name: string
  /** The text between \begin{name} and \end{name}. Options such as [ht] are still in it. */
  body: Span
}

const NAME = /[A-Za-z@]+\*?/y
const GAP = /\n(?:[ \t]*\n)+/y
const AS_IT_IS = new Set(['verbatim', 'verbatim*', 'Verbatim', 'lstlisting', 'minted', 'comment', 'filecontents', 'filecontents*'])
const ADDRESSES = new Set(['url', 'path', 'href', 'nolinkurl'])
const LONGEST_OPTION = 2000
const LONGEST_ADDRESS = 2000

/** A LaTeX text, read once from start to end. It accepts every mistake, because the author is still typing. */
export class Latex {
  readonly tokens: Token[] = []
  readonly environments: Environment[] = []
  readonly text: string

  constructor(text: string) {
    this.text = text
    new Reader(text, this.tokens, this.environments).read()
  }

  /** The number of the first token at or after a position. */
  tokenAt(position: number): number {
    let low = 0
    let high = this.tokens.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (this.tokens[middle].from < position) low = middle + 1
      else high = middle
    }
    return low
  }

  /** The token around a position, but not if the position is only at its edge */
  tokenAround(position: number): Token | undefined {
    const token = this.tokens[this.tokenAt(position) - 1]
    return token && token.to > position ? token : undefined
  }

  /** The text in { } after a command, and where the brackets end. Spaces and one [option] may be before it, or more with `options`. */
  argument(token: Token, skip = token.to, options = 1): (Span & { end: number }) | null {
    let at = skip
    for (let option = 0; option < options; option++) at = this.#afterOption(at)
    const open = this.tokens[this.tokenAt(at)]
    if (open?.kind !== 'open' || open.from !== at || open.pair < 0) return null
    const close = this.tokens[open.pair]
    return { from: open.to, to: close.from, end: close.to }
  }

  #afterOption(from: number): number {
    const start = afterSpaces(this.text, from)
    if (this.text[start] !== '[') return start
    const most = Math.min(this.text.length, start + LONGEST_OPTION)
    let depth = 0
    for (let at = start; at < most; at++) {
      const letter = this.text[at]
      if (letter === '\\') at++
      else if (letter === '{') depth++
      else if (letter === '}') depth--
      else if (letter === ']' && depth <= 0) return afterSpaces(this.text, at + 1)
    }
    return start
  }
}

/** The next letter that is not a space, but in the same paragraph */
function afterSpaces(text: string, from: number): number {
  let at = from
  let lines = 0
  while (at < text.length && (text[at] === ' ' || text[at] === '\t' || (text[at] === '\n' && !lines++))) at++
  return at
}

class Reader {
  #text: string
  #tokens: Token[]
  #environments: Environment[]
  #at = 0
  #brackets: number[] = []
  #begun: { name: string; from: number; body: number }[] = []
  /** How many environments of each name are begun */
  #begunNames = new Map<string, number>()
  /** Up to where there is no end for this kind of formula. So a strange text is not searched again and again. */
  #noEnd = new Map<string, number>()

  constructor(text: string, tokens: Token[], environments: Environment[]) {
    this.#text = text
    this.#tokens = tokens
    this.#environments = environments
  }

  read() {
    const text = this.#text
    while (this.#at < text.length) {
      const letter = text[this.#at]
      if (letter === '\\') this.#command()
      else if (letter === '%') this.#add('comment', this.#endOfLine(this.#at))
      else if (letter === '{') this.#open()
      else if (letter === '}') this.#close()
      else if (letter === '$') this.#dollars()
      else if (letter === '\n') this.#lineEnd()
      else this.#at++
    }
    this.#environments.sort((a, b) => a.from - b.from)
  }

  #add(kind: Token['kind'], to: number, more: Partial<Token> = {}) {
    this.#tokens.push({ kind, from: this.#at, to, name: '', pair: -1, ...more })
    this.#at = to
  }

  #endOfLine(from: number): number {
    const end = this.#text.indexOf('\n', from)
    return end < 0 ? this.#text.length : end
  }

  #lineEnd() {
    GAP.lastIndex = this.#at
    const gap = GAP.exec(this.#text)
    if (gap) this.#add('gap', this.#at + gap[0].length)
    else this.#at++
  }

  #open() {
    this.#brackets.push(this.#tokens.length)
    this.#add('open', this.#at + 1)
  }

  #close() {
    const open = this.#brackets.pop() ?? -1
    if (open >= 0) this.#tokens[open].pair = this.#tokens.length
    this.#add('close', this.#at + 1, { pair: open })
  }

  #command() {
    NAME.lastIndex = this.#at + 1
    const name = NAME.exec(this.#text)?.[0] ?? this.#text.slice(this.#at + 1, this.#at + 2)
    if (name === '(' || name === '[') return this.#formula(`\\${name}`, name === '(' ? '\\)' : '\\]', name === '[')
    const from = this.#at
    this.#add('command', from + 1 + name.length, { name })
    if (name === 'verb' || name === 'verb*') this.#verb()
    else if (name === 'begin') this.#begin(from)
    else if (name === 'end') this.#end(from)
    else if (ADDRESSES.has(name) && this.#text[this.#at] === '{') this.#address()
  }

  #dollars() {
    const sign = this.#text[this.#at + 1] === '$' ? '$$' : '$'
    this.#formula(sign, sign, sign === '$$')
  }

  #formula(start: string, end: string, display: boolean) {
    const inner = this.#at + start.length
    const close = this.#endOfFormula(inner, end)
    if (close < 0) this.#at = inner
    else this.#add('math', close + end.length, { inner: { from: inner, to: close }, display })
  }

  /** A formula always ends in its paragraph. */
  #endOfFormula(from: number, end: string): number {
    if (from <= (this.#noEnd.get(end) ?? -1)) return -1
    const text = this.#text
    let at = from
    for (; at < text.length; at++) {
      if (text.startsWith(end, at)) return at
      if (text[at] === '\\') at++
      else if (text[at] === '%') at = this.#endOfLine(at) - 1
      else if (text[at] === '\n') {
        GAP.lastIndex = at
        if (GAP.test(text)) break
      }
    }
    this.#noEnd.set(end, at)
    return -1
  }

  #verb() {
    const line = this.#text.slice(this.#at, this.#at + LONGEST_ADDRESS).split('\n', 1)[0]
    const end = line.indexOf(line[0], 1)
    if (end > 0) this.#add('code', this.#at + end + 1)
  }

  /** In an address, % is a normal letter. */
  #address() {
    const most = Math.min(this.#text.length, this.#at + LONGEST_ADDRESS)
    let depth = 0
    for (let at = this.#at; at < most && this.#text[at] !== '\n'; at++) {
      if (this.#text[at] === '{') depth++
      else if (this.#text[at] === '}' && !--depth) {
        this.#open()
        if (at > this.#at) this.#add('code', at)
        return
      }
    }
  }

  /** The name in \begin{name}. The brackets become tokens as always. */
  #environmentName(): string | null {
    const close = this.#text[this.#at] === '{' ? this.#text.indexOf('}', this.#at) : -1
    if (close < 0 || close - this.#at > 60) return null
    const name = this.#text.slice(this.#at + 1, close)
    if (/[\\{}\n%$]/.test(name)) return null
    this.#open()
    this.#at = close
    this.#close()
    return name
  }

  #begin(from: number) {
    const name = this.#environmentName()
    if (name === null) return
    this.#begun.push({ name, from, body: this.#at })
    this.#begunNames.set(name, (this.#begunNames.get(name) ?? 0) + 1)
    if (!AS_IT_IS.has(name)) return
    const end = this.#text.indexOf(`\\end{${name}}`, this.#at)
    if (end !== this.#at) this.#add('code', end < 0 ? this.#text.length : end)
  }

  #end(from: number) {
    const name = this.#environmentName()
    if (name === null || !this.#begunNames.get(name)) return
    // What is begun inside and has no end is a mistake of the author.
    for (let begun = this.#begun.pop(); begun; begun = this.#begun.pop()) {
      this.#begunNames.set(begun.name, this.#begunNames.get(begun.name)! - 1)
      if (begun.name !== name) continue
      this.#environments.push({ name, from: begun.from, to: this.#at, body: { from: begun.body, to: from } })
      return
    }
  }
}
