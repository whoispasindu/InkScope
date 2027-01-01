import {
  ACCENTS,
  BIG_SIZES,
  DELIM_COMMANDS,
  DOUBLE_STRUCK_HOLES,
  ENVIRONMENTS,
  ESCAPED,
  FUNCTIONS,
  GREEK_EXTRA_OFFSETS,
  IDENT_SYMBOLS,
  IGNORED_COMMANDS,
  LIMIT_BIG_OPS,
  LIMIT_FUNCTIONS,
  LOWER_GREEK,
  MATH_STYLE_COMMANDS,
  NOT_RELATIONS,
  OPERATOR_SYMBOLS,
  SCRIPT_LOWER_HOLES,
  SCRIPT_UPPER_HOLES,
  SPACES,
  UPPER_GREEK,
  VAR_UPPER_GREEK,
  type LimitsMode,
  type MathStyle,
} from './formulaSigns.ts'

/** One MathML element. An element has a text or children, never both. */
export interface MathPart {
  tag: string
  text?: string
  attributes?: Record<string, string>
  children?: MathPart[]
}

type TextStyle = 'plain' | 'bold' | 'italic'
type StopMode = 'brace' | 'bracket' | 'right' | 'dollar'

interface Atom {
  part: MathPart
  limits: LimitsMode
}

interface Parser {
  readonly src: string
  readonly len: number
  readonly numbers: Record<string, string>
  readonly display: boolean
  pos: number
  depth: number
}

const MAX_DEPTH = 60

const own = <T>(table: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(table, key) ? table[key] : undefined

const token = (tag: string, text: string, attributes?: Record<string, string>): MathPart =>
  attributes ? { tag, text, attributes } : { tag, text }

const container = (tag: string, children: MathPart[], attributes?: Record<string, string>): MathPart =>
  attributes ? { tag, children, attributes } : { tag, children }

const space = (width: string): MathPart => ({ tag: 'mspace', attributes: { width } })

const wrapRow = (parts: MathPart[]): MathPart =>
  parts.length === 1 ? parts[0] : container('mrow', parts)

const isAsciiLetter = (code: number): boolean =>
  (code >= 65 && code <= 90) || (code >= 97 && code <= 122)

const isDigit = (code: number): boolean => code >= 48 && code <= 57

const isWhitespace = (code: number): boolean =>
  code === 32 || code === 9 || code === 10 || code === 13

const isAsciiOperator = (code: number): boolean =>
  code === 43 || code === 45 || code === 42 || code === 47 || code === 61 ||
  code === 60 || code === 62 || code === 33 || code === 63 || code === 58 ||
  code === 59 || code === 44 || code === 46 || code === 124 || code === 39 ||
  code === 40 || code === 41 || code === 91 || code === 93

const isSingleCharDelim = (ch: string): boolean =>
  ch === '(' || ch === ')' || ch === '[' || ch === ']' ||
  ch === '|' || ch === '/' || ch === '.' || ch === '<' || ch === '>'

function mapAsciiLetter(code: number, style: MathStyle): string {
  const upper = code >= 65 && code <= 90
  const offset = upper ? code - 65 : code - 97
  switch (style) {
    case 'bold':
      return String.fromCodePoint((upper ? 0x1d400 : 0x1d41a) + offset)
    case 'bold-italic':
      return String.fromCodePoint((upper ? 0x1d468 : 0x1d482) + offset)
    case 'script': {
      const hole = upper ? SCRIPT_UPPER_HOLES[code] : SCRIPT_LOWER_HOLES[code]
      return String.fromCodePoint(hole ?? (upper ? 0x1d49c : 0x1d4b6) + offset)
    }
    case 'double-struck': {
      const hole = upper ? DOUBLE_STRUCK_HOLES[code] : undefined
      return String.fromCodePoint(hole ?? (upper ? 0x1d538 : 0x1d552) + offset)
    }
    case 'sans':
      return String.fromCodePoint((upper ? 0x1d5a0 : 0x1d5ba) + offset)
    case 'mono':
      return String.fromCodePoint((upper ? 0x1d670 : 0x1d68a) + offset)
    case 'default':
    case 'roman':
    case 'italic':
      return String.fromCharCode(code)
  }
}

function mapDigit(code: number, style: MathStyle): string {
  const offset = code - 48
  switch (style) {
    case 'bold':
    case 'bold-italic':
      return String.fromCodePoint(0x1d7ce + offset)
    case 'double-struck':
      return String.fromCodePoint(0x1d7d8 + offset)
    case 'sans':
      return String.fromCodePoint(0x1d7e2 + offset)
    case 'mono':
      return String.fromCodePoint(0x1d7f6 + offset)
    case 'default':
    case 'roman':
    case 'italic':
    case 'script':
      return String.fromCharCode(code)
  }
}

function mapGreekBold(ch: string, boldItalic: boolean): string | null {
  const cp = ch.charCodeAt(0)
  const base = boldItalic ? 0x1d71c : 0x1d6a8
  if (cp >= 0x0391 && cp <= 0x03a9 && cp !== 0x03a2) {
    return String.fromCodePoint(base + (cp - 0x0391))
  }
  if (cp >= 0x03b1 && cp <= 0x03c9) {
    return String.fromCodePoint(base + 26 + (cp - 0x03b1))
  }
  const extra = GREEK_EXTRA_OFFSETS[cp]
  return extra !== undefined ? String.fromCodePoint(base + extra) : null
}

function styleLetter(ch: string, style: MathStyle): MathPart {
  if (style === 'roman') return token('mi', ch, { mathvariant: 'normal' })
  return token('mi', mapAsciiLetter(ch.charCodeAt(0), style))
}

function styleNumber(text: string, style: MathStyle): MathPart {
  if (
    style !== 'bold' && style !== 'bold-italic' &&
    style !== 'double-struck' && style !== 'sans' && style !== 'mono'
  ) {
    return token('mn', text)
  }
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    out += isDigit(code) ? mapDigit(code, style) : text[i]
  }
  return token('mn', out)
}

function styleGreek(ch: string, defaultUpright: boolean, style: MathStyle): MathPart {
  if (style === 'bold' || style === 'bold-italic') {
    const mapped = mapGreekBold(ch, style === 'bold-italic')
    if (mapped) return token('mi', mapped)
  }
  if (style === 'roman' || (defaultUpright && style !== 'italic')) {
    return token('mi', ch, { mathvariant: 'normal' })
  }
  return token('mi', ch)
}

function styleTextChar(ch: string, mode: TextStyle): string {
  if (mode === 'plain') return ch
  const code = ch.charCodeAt(0)
  if (mode === 'bold') {
    if (isAsciiLetter(code)) return mapAsciiLetter(code, 'bold')
    if (isDigit(code)) return mapDigit(code, 'bold')
    return ch
  }
  // Mathematical Italic (with Planck constant hole at lowercase h)
  if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d434 + (code - 65))
  if (code >= 97 && code <= 122) {
    return String.fromCodePoint(code === 104 ? 0x210e : 0x1d44e + (code - 97))
  }
  return ch
}

function enter(p: Parser): boolean {
  if (p.depth >= MAX_DEPTH) return false
  p.depth++
  return true
}

function leave(p: Parser): void {
  p.depth--
}

function skipSpaceAndComments(p: Parser): void {
  while (p.pos < p.len) {
    const code = p.src.charCodeAt(p.pos)
    if (isWhitespace(code)) {
      p.pos++
    } else if (code === 37) {
      // % starts a comment to the end of the line
      p.pos++
      while (p.pos < p.len && p.src.charCodeAt(p.pos) !== 10) p.pos++
    } else {
      break
    }
  }
}

function matchControlWord(p: Parser, word: string): boolean {
  if (p.src.charCodeAt(p.pos) !== 92) return false
  const start = p.pos + 1
  const end = start + word.length
  if (end > p.len || !p.src.startsWith(word, start)) return false
  if (end < p.len && isAsciiLetter(p.src.charCodeAt(end))) return false
  p.pos = end
  return true
}

/** Reads a command after the leading backslash. Returns null at end of input. */
function readCommandName(p: Parser): string | null {
  p.pos++ // skip backslash
  if (p.pos >= p.len) return null
  const start = p.pos
  if (isAsciiLetter(p.src.charCodeAt(p.pos))) {
    p.pos++
    while (p.pos < p.len && isAsciiLetter(p.src.charCodeAt(p.pos))) p.pos++
    return p.src.slice(start, p.pos)
  }
  p.pos++
  return p.src[start]
}

/** Reads a raw balanced brace group (used for \label and environment names). */
function readRawBraced(p: Parser): string | null {
  skipSpaceAndComments(p)
  if (p.pos >= p.len || p.src.charCodeAt(p.pos) !== 123) return null
  p.pos++
  const start = p.pos
  let braceDepth = 1
  while (p.pos < p.len && braceDepth > 0) {
    const code = p.src.charCodeAt(p.pos)
    if (code === 92) {
      p.pos += 2
      continue
    }
    if (code === 37) {
      p.pos++
      while (p.pos < p.len && p.src.charCodeAt(p.pos) !== 10) p.pos++
      continue
    }
    if (code === 123) {
      braceDepth++
      if (p.depth + braceDepth > MAX_DEPTH) return null
    } else if (code === 125) {
      braceDepth--
      if (braceDepth === 0) {
        const text = p.src.slice(start, p.pos)
        p.pos++
        return text
      }
    }
    p.pos++
  }
  return null
}

function skipArrayColSpec(p: Parser): boolean {
  const spec = readRawBraced(p)
  if (spec === null) return false
  for (let i = 0; i < spec.length; i++) {
    const ch = spec[i]
    if (ch !== 'l' && ch !== 'c' && ch !== 'r' && ch !== '|' && !isWhitespace(spec.charCodeAt(i))) {
      return false
    }
  }
  return true
}

function skipLineBreakOption(p: Parser): boolean {
  if (p.pos < p.len && p.src.charCodeAt(p.pos) === 42) p.pos++ // optional *
  skipSpaceAndComments(p)
  if (p.pos >= p.len || p.src.charCodeAt(p.pos) !== 91) return true // no [...]
  p.pos++
  while (p.pos < p.len) {
    const code = p.src.charCodeAt(p.pos)
    if (code === 93) {
      p.pos++
      return true
    }
    if (code === 123 || code === 125 || code === 92) return false
    p.pos++
  }
  return false
}

function readDelimiter(p: Parser): string | null {
  skipSpaceAndComments(p)
  if (p.pos >= p.len) return null
  const ch = p.src[p.pos]
  if (isSingleCharDelim(ch)) {
    p.pos++
    return ch
  }
  if (ch === '\\') {
    const cmd = readCommandName(p)
    if (cmd === null) return null
    return own(DELIM_COMMANDS, cmd) ?? null
  }
  return null
}

const isLinkedOp = (ch: string): boolean =>
  ch === '+' || ch === '=' || ch === '<' || ch === '>' || ch === '±' ||
  ch === '×' || ch === '≤' || ch === '≥' || ch === '−' || ch === '/' ||
  ch === ',' || ch === '(' || ch === ')' || ch === '%'

/** Turns a linked number's plain value (such as "13.0" or "< 0.001") into MathML. */
function buildLinkedNumber(value: string): MathPart {
  const children: MathPart[] = []
  let i = 0
  while (i < value.length) {
    const code = value.charCodeAt(i)
    if (isWhitespace(code)) {
      i++
      continue
    }
    if (isDigit(code) || (code === 46 && i + 1 < value.length && isDigit(value.charCodeAt(i + 1)))) {
      const start = i
      while (i < value.length && isDigit(value.charCodeAt(i))) i++
      if (i < value.length && value.charCodeAt(i) === 46 && i + 1 < value.length && isDigit(value.charCodeAt(i + 1))) {
        i++
        while (i < value.length && isDigit(value.charCodeAt(i))) i++
      }
      children.push(token('mn', value.slice(start, i)))
      continue
    }
    const ch = value[i]
    if (ch === '-') {
      children.push(token('mo', '−'))
      i++
      continue
    }
    if (isLinkedOp(ch)) {
      children.push(token('mo', ch))
      i++
      continue
    }
    const start = i
    while (i < value.length) {
      const next = value.charCodeAt(i)
      const c = value[i]
      if (isWhitespace(next) || isDigit(next) || c === '-' || isLinkedOp(c)) break
      i++
    }
    children.push(token('mtext', value.slice(start, i)))
  }
  return container('mrow', children, { class: 'visual-number' })
}

function parseNotCommand(p: Parser): Atom | null {
  skipSpaceAndComments(p)
  if (p.pos >= p.len) return null
  const ch = p.src[p.pos]
  if (ch === '=') { p.pos++; return { part: token('mo', '≠'), limits: 'none' } }
  if (ch === '<') { p.pos++; return { part: token('mo', '≮'), limits: 'none' } }
  if (ch === '>') { p.pos++; return { part: token('mo', '≯'), limits: 'none' } }
  if (ch === '\\') {
    const cmd = readCommandName(p)
    if (cmd === null) return null
    const negated = own(NOT_RELATIONS, cmd)
    return negated ? { part: token('mo', negated), limits: 'none' } : null
  }
  return null
}

function parseOperatorName(p: Parser): Atom | null {
  skipSpaceAndComments(p)
  let limits: LimitsMode = 'none'
  if (p.pos < p.len && p.src.charCodeAt(p.pos) === 42) {
    limits = 'display'
    p.pos++
    skipSpaceAndComments(p)
  }
  if (p.pos >= p.len || p.src.charCodeAt(p.pos) !== 123) return null
  if (!enter(p)) return null
  p.pos++
  let text = ''
  while (p.pos < p.len) {
    const code = p.src.charCodeAt(p.pos)
    if (code === 125) {
      p.pos++
      leave(p)
      return { part: token('mi', text, { mathvariant: 'normal' }), limits }
    }
    if (isWhitespace(code)) {
      p.pos++
      continue
    }
    if (code === 37) {
      p.pos++
      while (p.pos < p.len && p.src.charCodeAt(p.pos) !== 10) p.pos++
      continue
    }
    if (code === 126) {
      text += '\u00a0'
      p.pos++
      continue
    }
    if (code === 92) {
      const cmd = readCommandName(p)
      if (cmd === null) { leave(p); return null }
      const esc = own(ESCAPED, cmd)
      if (esc !== undefined) { text += esc; continue }
      if (cmd === ',' || cmd === 'thinspace') { text += '\u2009'; continue }
      if (cmd === ':' || cmd === ';' || cmd === ' ' || cmd === '\t' || cmd === '\n' || cmd === '\r') {
        text += ' '
        continue
      }
      leave(p)
      return null
    }
    if (code === 123 || code === 36 || code === 35 || code === 38 || code === 94 || code === 95) {
      leave(p)
      return null
    }
    text += code === 45 ? '−' : p.src[p.pos]
    p.pos++
  }
  leave(p)
  return null
}

function parseTextGroup(p: Parser, mode: TextStyle, parts: MathPart[], state: { buf: string }): boolean {
  const flush = () => {
    if (state.buf.length > 0) {
      parts.push(token('mtext', state.buf))
      state.buf = ''
    }
  }
  while (p.pos < p.len) {
    const code = p.src.charCodeAt(p.pos)
    if (code === 125) {
      p.pos++
      return true
    }
    if (code === 123) {
      if (!enter(p)) return false
      p.pos++
      const ok = parseTextGroup(p, mode, parts, state)
      leave(p)
      if (!ok) return false
      continue
    }
    if (code === 37) {
      p.pos++
      while (p.pos < p.len && p.src.charCodeAt(p.pos) !== 10) p.pos++
      continue
    }
    if (code === 126) {
      state.buf += '\u00a0'
      p.pos++
      continue
    }
    if (isWhitespace(code)) {
      while (p.pos < p.len && isWhitespace(p.src.charCodeAt(p.pos))) p.pos++
      state.buf += ' '
      continue
    }
    if (code === 36) {
      flush()
      if (!enter(p)) return false
      p.pos++
      const mathParts = parseSequence(p, 'default', 'dollar')
      leave(p)
      if (mathParts === null) return false
      for (const item of mathParts) parts.push(item)
      continue
    }
    if (code === 35 || code === 38 || code === 94 || code === 95) return false
    if (code === 92) {
      const cmd = readCommandName(p)
      if (cmd === null) return false
      const esc = own(ESCAPED, cmd)
      if (esc !== undefined) { state.buf += esc; continue }
      if (cmd === ' ' || cmd === '\t' || cmd === '\n' || cmd === '\r') { state.buf += ' '; continue }
      if (cmd === ',' || cmd === 'thinspace') { state.buf += '\u2009'; continue }
      if (cmd === ':' || cmd === ';' || cmd === 'medspace' || cmd === 'thickspace') { state.buf += ' '; continue }
      if (cmd === 'quad') { state.buf += '\u2001'; continue }
      if (cmd === 'qquad') { state.buf += '\u2001\u2001'; continue }
      if (cmd === 'text' || cmd === 'textrm' || cmd === 'textbf' || cmd === 'textit' || cmd === 'emph') {
        const nextMode: TextStyle = cmd === 'textbf' ? 'bold' : cmd === 'textit' || cmd === 'emph' ? 'italic' : 'plain'
        skipSpaceAndComments(p)
        if (p.pos >= p.len || p.src.charCodeAt(p.pos) !== 123) return false
        if (!enter(p)) return false
        p.pos++
        const ok = parseTextGroup(p, nextMode, parts, state)
        leave(p)
        if (!ok) return false
        continue
      }
      const linked = own(p.numbers, cmd)
      if (linked !== undefined) {
        if (p.pos + 1 < p.len && p.src.charCodeAt(p.pos) === 123 && p.src.charCodeAt(p.pos + 1) === 125) {
          p.pos += 2
        }
        flush()
        parts.push(buildLinkedNumber(linked))
        continue
      }
      return false
    }
    state.buf += styleTextChar(p.src[p.pos], mode)
    p.pos++
  }
  return false
}

function parseTextCommand(p: Parser, mode: TextStyle): Atom | null {
  skipSpaceAndComments(p)
  if (p.pos >= p.len || p.src.charCodeAt(p.pos) !== 123) return null
  if (!enter(p)) return null
  p.pos++
  const parts: MathPart[] = []
  const state = { buf: '' }
  const ok = parseTextGroup(p, mode, parts, state)
  leave(p)
  if (!ok) return null
  if (parts.length === 0) return { part: token('mtext', state.buf), limits: 'none' }
  if (state.buf.length > 0) parts.push(token('mtext', state.buf))
  return { part: wrapRow(parts), limits: 'none' }
}

/** Parses one command argument (a brace group or a single token) at depth + 1. */
function parseArgParts(p: Parser, style: MathStyle): MathPart[] | null {
  skipSpaceAndComments(p)
  if (p.pos >= p.len) return null
  if (!enter(p)) return null
  let result: MathPart[] | null
  if (p.src.charCodeAt(p.pos) === 123) {
    p.pos++
    result = parseSequence(p, style, 'brace')
  } else {
    result = parseSingleArgToken(p, style)
  }
  leave(p)
  return result
}

function parseSingleArgToken(p: Parser, style: MathStyle): MathPart[] | null {
  while (p.pos < p.len) {
    skipSpaceAndComments(p)
    if (p.pos >= p.len) return null
    const atom = parseAtom(p, style, false, true)
    if (atom === null) return null
    if (atom === 'skip') continue
    return [atom.part]
  }
  return null
}

function parseArg(p: Parser, style: MathStyle): MathPart | null {
  const parts = parseArgParts(p, style)
  return parts === null ? null : wrapRow(parts)
}

function parseFraction(p: Parser, style: MathStyle, displayAttr?: 'true' | 'false'): Atom | null {
  const num = parseArg(p, style)
  if (num === null) return null
  const den = parseArg(p, style)
  if (den === null) return null
  const attrs = displayAttr ? { displaystyle: displayAttr } : undefined
  return { part: container('mfrac', [num, den], attrs), limits: 'none' }
}

function parseBinom(p: Parser, style: MathStyle, displayAttr?: 'true' | 'false'): Atom | null {
  const top = parseArg(p, style)
  if (top === null) return null
  const bottom = parseArg(p, style)
  if (bottom === null) return null
  const attrs: Record<string, string> = displayAttr
    ? { linethickness: '0', displaystyle: displayAttr }
    : { linethickness: '0' }
  return {
    part: container('mrow', [
      token('mo', '(', { stretchy: 'true' }),
      container('mfrac', [top, bottom], attrs),
      token('mo', ')', { stretchy: 'true' }),
    ]),
    limits: 'none',
  }
}

function parseSqrt(p: Parser, style: MathStyle): Atom | null {
  skipSpaceAndComments(p)
  let indexParts: MathPart[] | null = null
  if (p.pos < p.len && p.src.charCodeAt(p.pos) === 91) {
    if (!enter(p)) return null
    p.pos++
    indexParts = parseSequence(p, style, 'bracket')
    leave(p)
    if (indexParts === null) return null
  }
  const body = parseArgParts(p, style)
  if (body === null) return null
  if (indexParts !== null && indexParts.length > 0) {
    return { part: container('mroot', [wrapRow(body), wrapRow(indexParts)]), limits: 'none' }
  }
  return { part: container('msqrt', body), limits: 'none' }
}

function parseLeftRight(p: Parser, style: MathStyle): Atom | null {
  const leftDelim = readDelimiter(p)
  if (leftDelim === null) return null
  if (!enter(p)) return null
  const inner = parseSequence(p, style, 'right')
  leave(p)
  if (inner === null) return null
  const rightDelim = readDelimiter(p)
  if (rightDelim === null) return null
  const children: MathPart[] = []
  if (leftDelim !== '.') children.push(token('mo', leftDelim, { stretchy: 'true' }))
  for (const item of inner) children.push(item)
  if (rightDelim !== '.') children.push(token('mo', rightDelim, { stretchy: 'true' }))
  return { part: container('mrow', children), limits: 'none' }
}

function buildTable(rows: MathPart[][][]): MathPart {
  return container(
    'mtable',
    rows.map((row) => container('mtr', row.map((cell) => container('mtd', cell)))),
  )
}

function parseEnvironment(p: Parser, style: MathStyle): Atom | null {
  const name = readRawBraced(p)
  if (name === null) return null
  const spec = own(ENVIRONMENTS, name)
  if (!spec) return null
  if (spec.hasColSpec && !skipArrayColSpec(p)) return null
  if (!enter(p)) return null

  const rows: MathPart[][][] = []
  let row: MathPart[][] = []
  let cell: MathPart[] = []
  let closed = false

  while (p.pos < p.len) {
    skipSpaceAndComments(p)
    if (p.pos >= p.len) break
    if (matchControlWord(p, 'end')) {
      const endName = readRawBraced(p)
      if (endName !== name) { leave(p); return null }
      closed = true
      break
    }
    const code = p.src.charCodeAt(p.pos)
    if (code === 38) {
      row.push(cell)
      cell = []
      p.pos++
      continue
    }
    if (code === 92 && p.pos + 1 < p.len && p.src.charCodeAt(p.pos + 1) === 92) {
      p.pos += 2
      if (!skipLineBreakOption(p)) { leave(p); return null }
      row.push(cell)
      rows.push(row)
      row = []
      cell = []
      continue
    }
    if (code === 125) { leave(p); return null }
    const item = parseItem(p, style, false)
    if (item === null) { leave(p); return null }
    if (item !== 'skip') cell.push(item)
  }

  leave(p)
  if (!closed) return null
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  const table = buildTable(rows)
  if (!spec.left && !spec.right) return { part: table, limits: 'none' }
  const children: MathPart[] = []
  if (spec.left) children.push(token('mo', spec.left, { stretchy: 'true' }))
  children.push(table)
  if (spec.right) children.push(token('mo', spec.right, { stretchy: 'true' }))
  return { part: container('mrow', children), limits: 'none' }
}

function parseCommand(p: Parser, style: MathStyle, allowMiddle: boolean): Atom | 'skip' | null {
  const cmd = readCommandName(p)
  if (cmd === null) return null

  if (IGNORED_COMMANDS.has(cmd)) return 'skip'
  if (cmd === 'label') return readRawBraced(p) === null ? null : 'skip'

  const esc = own(ESCAPED, cmd)
  if (esc !== undefined) return { part: token('mo', esc), limits: 'none' }

  const spaceWidth = own(SPACES, cmd)
  if (spaceWidth !== undefined) return { part: space(spaceWidth), limits: 'none' }

  if (cmd === 'frac') return parseFraction(p, style)
  if (cmd === 'dfrac') return parseFraction(p, style, 'true')
  if (cmd === 'tfrac') return parseFraction(p, style, 'false')
  if (cmd === 'binom') return parseBinom(p, style)
  if (cmd === 'dbinom') return parseBinom(p, style, 'true')
  if (cmd === 'tbinom') return parseBinom(p, style, 'false')
  if (cmd === 'sqrt') return parseSqrt(p, style)
  if (cmd === 'left') return parseLeftRight(p, style)
  if (cmd === 'begin') return parseEnvironment(p, style)
  if (cmd === 'not') return parseNotCommand(p)
  if (cmd === 'operatorname') return parseOperatorName(p)
  if (cmd === 'text' || cmd === 'textrm') return parseTextCommand(p, 'plain')
  if (cmd === 'textbf') return parseTextCommand(p, 'bold')
  if (cmd === 'textit') return parseTextCommand(p, 'italic')

  if (cmd === 'middle') {
    if (!allowMiddle) return null
    const delim = readDelimiter(p)
    if (delim === null) return null
    return delim === '.' ? 'skip' : { part: token('mo', delim, { stretchy: 'true' }), limits: 'none' }
  }

  const bigSize = own(BIG_SIZES, cmd)
  if (bigSize !== undefined) {
    const delim = readDelimiter(p)
    if (delim === null) return null
    if (delim === '.') return 'skip'
    return {
      part: token('mo', delim, { stretchy: 'true', minsize: bigSize, maxsize: bigSize }),
      limits: 'none',
    }
  }

  const nextStyle = own(MATH_STYLE_COMMANDS, cmd)
  if (nextStyle !== undefined) {
    const styled = parseArg(p, nextStyle)
    return styled === null ? null : { part: styled, limits: 'none' }
  }

  const accent = own(ACCENTS, cmd)
  if (accent !== undefined) {
    const base = parseArg(p, style)
    if (base === null) return null
    const opAttrs: Record<string, string> = { stretchy: accent.stretchy ? 'true' : 'false' }
    const wrapperAttrs: Record<string, string> | undefined = accent.accent
      ? (accent.tag === 'mover' ? { accent: 'true' } : { accentunder: 'true' })
      : undefined
    return {
      part: container(accent.tag, [base, token('mo', accent.symbol, opAttrs)], wrapperAttrs),
      limits: accent.limits,
    }
  }

  const lowerGreek = own(LOWER_GREEK, cmd)
  if (lowerGreek !== undefined) return { part: styleGreek(lowerGreek, false, style), limits: 'none' }

  const upperGreek = own(UPPER_GREEK, cmd)
  if (upperGreek !== undefined) return { part: styleGreek(upperGreek, true, style), limits: 'none' }

  const varUpperGreek = own(VAR_UPPER_GREEK, cmd)
  if (varUpperGreek !== undefined) return { part: styleGreek(varUpperGreek, false, style), limits: 'none' }

  const ident = own(IDENT_SYMBOLS, cmd)
  if (ident !== undefined) return { part: token('mi', ident), limits: 'none' }

  const bigOp = own(LIMIT_BIG_OPS, cmd)
  if (bigOp !== undefined) return { part: token('mo', bigOp), limits: 'display' }

  const op = own(OPERATOR_SYMBOLS, cmd)
  if (op !== undefined) {
    if ((cmd === 'partial' || cmd === 'nabla') && (style === 'bold' || style === 'bold-italic')) {
      const mapped = mapGreekBold(op, style === 'bold-italic')
      if (mapped) return { part: token('mo', mapped), limits: 'none' }
    }
    return { part: token('mo', op), limits: 'none' }
  }

  const fnName = own(FUNCTIONS, cmd)
  if (fnName !== undefined) {
    return {
      part: token('mi', fnName, { mathvariant: 'normal' }),
      limits: LIMIT_FUNCTIONS.has(cmd) ? 'display' : 'none',
    }
  }

  const linked = own(p.numbers, cmd)
  if (linked !== undefined) {
    skipSpaceAndComments(p)
    if (p.pos + 1 < p.len && p.src.charCodeAt(p.pos) === 123 && p.src.charCodeAt(p.pos + 1) === 125) {
      p.pos += 2
    }
    return { part: buildLinkedNumber(linked), limits: 'none' }
  }

  return null
}

function parseAtom(p: Parser, style: MathStyle, allowMiddle: boolean, singleDigit: boolean): Atom | 'skip' | null {
  const code = p.src.charCodeAt(p.pos)

  if (code === 123) {
    if (!enter(p)) return null
    p.pos++
    const items = parseSequence(p, style, 'brace')
    leave(p)
    return items === null ? null : { part: wrapRow(items), limits: 'none' }
  }

  if (code === 92) return parseCommand(p, style, allowMiddle)

  if (code === 126) {
    p.pos++
    return { part: space('0.278em'), limits: 'none' }
  }

  if (isAsciiLetter(code)) {
    p.pos++
    return { part: styleLetter(p.src[p.pos - 1], style), limits: 'none' }
  }

  if (isDigit(code)) {
    if (singleDigit) {
      p.pos++
      return { part: styleNumber(p.src[p.pos - 1], style), limits: 'none' }
    }
    const start = p.pos
    while (p.pos < p.len && isDigit(p.src.charCodeAt(p.pos))) p.pos++
    if (p.pos + 1 < p.len && p.src.charCodeAt(p.pos) === 46 && isDigit(p.src.charCodeAt(p.pos + 1))) {
      p.pos++
      while (p.pos < p.len && isDigit(p.src.charCodeAt(p.pos))) p.pos++
    }
    return { part: styleNumber(p.src.slice(start, p.pos), style), limits: 'none' }
  }

  if (code === 46 && !singleDigit && p.pos + 1 < p.len && isDigit(p.src.charCodeAt(p.pos + 1))) {
    const start = p.pos
    p.pos++
    while (p.pos < p.len && isDigit(p.src.charCodeAt(p.pos))) p.pos++
    return { part: styleNumber(p.src.slice(start, p.pos), style), limits: 'none' }
  }

  if (isAsciiOperator(code)) {
    p.pos++
    const ch = p.src[p.pos - 1]
    const text = ch === '-' ? '−' : ch === "'" ? '′' : ch
    return { part: token('mo', text), limits: 'none' }
  }

  return null
}

function parseItem(p: Parser, style: MathStyle, allowMiddle: boolean): MathPart | 'skip' | null {
  const code = p.src.charCodeAt(p.pos)
  let base: Atom
  if (code === 94 || code === 95) {
    // Leading script with no explicit base (for example ^2 or _0)
    base = { part: container('mrow', []), limits: 'none' }
  } else {
    const parsed = parseAtom(p, style, allowMiddle, false)
    if (parsed === null || parsed === 'skip') return parsed
    base = parsed
  }

  let sub: MathPart | undefined
  let sup: MathPart | undefined

  while (p.pos < p.len) {
    skipSpaceAndComments(p)
    if (p.pos >= p.len) break
    if (matchControlWord(p, 'limits') || matchControlWord(p, 'nolimits')) continue
    const next = p.src.charCodeAt(p.pos)
    if (next === 95) {
      if (sub !== undefined) return null
      p.pos++
      const arg = parseArg(p, style)
      if (arg === null) return null
      sub = arg
    } else if (next === 94) {
      if (sup !== undefined) return null
      p.pos++
      const arg = parseArg(p, style)
      if (arg === null) return null
      sup = arg
    } else {
      break
    }
  }

  const underOver = base.limits === 'always' || (base.limits === 'display' && p.display)
  if (sub !== undefined && sup !== undefined) {
    return container(underOver ? 'munderover' : 'msubsup', [base.part, sub, sup])
  }
  if (sub !== undefined) return container(underOver ? 'munder' : 'msub', [base.part, sub])
  if (sup !== undefined) return container(underOver ? 'mover' : 'msup', [base.part, sup])
  return base.part
}

function parseSequence(p: Parser, style: MathStyle, stop: StopMode): MathPart[] | null {
  const items: MathPart[] = []
  while (p.pos < p.len) {
    skipSpaceAndComments(p)
    if (p.pos >= p.len) return null
    const code = p.src.charCodeAt(p.pos)
    if (stop === 'brace' && code === 125) { p.pos++; return items }
    if (stop === 'bracket' && code === 93) { p.pos++; return items }
    if (stop === 'dollar' && code === 36) { p.pos++; return items }
    if (stop === 'right' && matchControlWord(p, 'right')) return items
    if (code === 125 || code === 38) return null
    if (code === 92 && p.pos + 1 < p.len && p.src.charCodeAt(p.pos + 1) === 92) return null
    const item = parseItem(p, style, stop === 'right')
    if (item === null) return null
    if (item !== 'skip') items.push(item)
  }
  return null
}

/** The formula as MathML, or null if it has something that InkScope cannot show. `numbers` are the linked numbers of the paper: the name without the backslash, and its value. */
export function formulaTree(latex: string, numbers: Record<string, string>, display: boolean): MathPart | null {
  const p: Parser = { src: latex, len: latex.length, numbers, display, pos: 0, depth: 0 }
  const rows: MathPart[][][] = []
  let row: MathPart[][] = []
  let cell: MathPart[] = []
  let sawTableSep = false

  while (p.pos < p.len) {
    skipSpaceAndComments(p)
    if (p.pos >= p.len) break
    const code = p.src.charCodeAt(p.pos)
    if (code === 38) {
      sawTableSep = true
      row.push(cell)
      cell = []
      p.pos++
      continue
    }
    if (code === 92 && p.pos + 1 < p.len && p.src.charCodeAt(p.pos + 1) === 92) {
      sawTableSep = true
      p.pos += 2
      if (!skipLineBreakOption(p)) return null
      row.push(cell)
      rows.push(row)
      row = []
      cell = []
      continue
    }
    if (code === 125) return null
    const item = parseItem(p, 'default', false)
    if (item === null) return null
    if (item !== 'skip') cell.push(item)
  }

  let children: MathPart[]
  if (!sawTableSep) {
    children = cell
  } else {
    if (cell.length > 0 || row.length > 0 || rows.length === 0) {
      row.push(cell)
      rows.push(row)
    }
    children = [buildTable(rows)]
  }

  return display ? container('math', children, { display: 'block' }) : container('math', children)
}
