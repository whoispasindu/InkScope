import type { CompiledPaper, FilePlace } from '../../shared/manuscript/paperEngine.ts'
import { LOWER_GREEK } from './formulaSigns.ts'

export interface PaperProblem {
  /** One sentence for the author. */
  title: string
  /** What to do next. */
  help: string
  /** Up to 300 characters from the log, with the original line breaks. */
  raw: string
  place: FilePlace | null
  /** Replace this text on the indicated line. */
  fix?: { from: string; to: string }
  /** Package or layout name without .sty or .cls. */
  missing?: string
  /** True if the paper can be right, and only InkScope cannot do this */
  onlyHere?: boolean
}

type Texts = { name: string; text: string }[]
type Explanation = Omit<PaperProblem, 'raw' | 'place'>
const EMPTY_LINE = { title: 'A formula is empty, or it has an empty line', help: 'LaTeX does not allow an empty line in a formula. Write the formula, or take the line out.' }
const seeLog = 'Look at the LaTeX log to see why.'

const usual = [
  ...Object.keys(LOWER_GREEK),
  ...`documentclass usepackage begin end input include includeonly newcommand renewcommand providecommand
  DeclareMathOperator def newenvironment newtheorem setlength title author date today maketitle tableofcontents
  part chapter section subsection subsubsection paragraph appendix item footnote text textbf textit texttt
  textrm textsc textsf emph underline large small normalsize noindent newline newpage clearpage hspace vspace
  centering includegraphics graphicspath caption label ref pageref eqref autoref cite citep citet nocite
  bibliography bibliographystyle addbibresource printbibliography url href hline multicolumn toprule midrule
  bottomrule frac dfrac tfrac sqrt sum prod int lim log exp sin cos tan left right times cdot pm leq geq
  approx infty partial nabla mathrm mathbf mathbb mathcal mathit operatorname overline hat bar vec quad
  Delta Gamma Sigma Omega LaTeX`.split(/\s+/),
]

function distance(a: string, b: string) {
  if (a === b) return 0.1 // The original names differed only in case.
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const above = row[j]
      row[j] = Math.min(above + 1, row[j - 1] + 1, diagonal + Number(a[i - 1] !== b[j - 1]))
      diagonal = above
    }
  }
  return row[b.length]
}

function* definitions(texts: Texts) {
  const seen = new Set<string>()
  for (const { text } of texts) {
    const definition = /%[^\n]*|\\[\\%]|\\(?:newcommand|renewcommand|providecommand|DeclareMathOperator|def)\*?\s*(?:\{\s*)?\\([a-zA-Z@]+)/g
    for (const match of text.matchAll(definition)) {
      const name = match[1]
      if (!name || seen.has(name)) continue
      if (seen.size < 1000) seen.add(name)
      yield name
    }
  }
}

function nearName(name: string, linked: string[], texts: Texts) {
  // Keep the work per definition bounded even for a made-up command a megabyte long.
  if (name.length > 128) return
  const lower = name.toLowerCase()
  const limit = Math.max(1.2, name.length / 3)
  let best = Infinity
  let nearest
  for (const names of [linked, usual, definitions(texts)]) {
    for (const candidate of names) {
      if (candidate === name) return
      const gap = Math.abs(candidate.length - name.length)
      if (gap > limit || gap >= best) continue
      const other = candidate.toLowerCase()
      if (best <= 1 && other !== lower) continue
      const changes = distance(lower, other)
      if (changes <= limit && changes < best) {
        nearest = candidate
        best = changes
      }
    }
  }
  return nearest
}

function unknownCommand(command: string, linked: string[], texts: Texts): Explanation {
  const title = command ? `LaTeX does not know ${command}` : 'LaTeX does not know this command'
  const near = command && nearName(command.slice(1), linked, texts)
  if (!near) return { title, help: 'Is the name right? Perhaps the paper needs a package for it.' }
  const to = `\\${near}`
  return { title, help: `Perhaps you meant ${to}.`, fix: { from: command, to } }
}

function missingFile(file: string): Explanation {
  if (/\.(sty|cls)$/i.test(file)) {
    const missing = file.slice(0, -4)
    const what = /\.cls$/i.test(file) ? 'layout' : 'package'
    return {
      title: `The ${what} ${missing} is not on this computer`,
      help: 'InkScope comes with the packages that most papers use. This one must come from the internet once.',
      missing,
    }
  }
  return { title: `The file ${file} is not there`, help: 'Is the name right? LaTeX looks in the folder of your main file.' }
}

const advice: [string, string, string][] = [
  ['Missing $ inserted', 'A formula needs a “$”', 'Put a “$” before and after the formula. For an underscore in ordinary text, write \\_.'],
  ['Missing } inserted', 'A closing “}” is missing', 'Look for an opening “{” and add “}” at the end of its text.'],
  ['Missing { inserted', 'An opening “{” is missing', 'Add “{” where the text or formula starts.'],
  ['Extra }, or forgotten $', 'There is an extra “}” or a missing “$”', 'Remove the extra “}” or add “$” at the end of the formula.'],
  ['Extra alignment tab', 'This row has too many columns', 'Remove an extra “&” or add another column to the table.'],
  ['Misplaced alignment tab', 'An “&” is in the wrong place', 'To print an “&” in the text, write \\&.'],
  ['Missing \\begin{document}', 'The paper needs \\begin{document} before the text', 'Put \\begin{document} after the packages and before the first words of the paper.'],
  ['Illegal parameter number', 'LaTeX cannot use “#” here', 'To print a “#”, write \\#. In a command you define, check the number after “#”.'],
  ['Double superscript', 'Two raised parts follow the same letter', 'Put them together in braces, as in “x^{ab}”.'],
  ['Double subscript', 'Two lower parts follow the same letter', 'Put them together in braces, as in “x_{ab}”.'],
  ['Missing number', 'LaTeX needs a number here', 'Check the value you gave the command. For a length, write a number and a unit, such as “2 cm”.'],
  ['Illegal unit of measure', 'LaTeX cannot read this unit of length', 'Write a unit after the number, such as “2 cm” or “10 pt”.'],
  ['Can be used only in preamble', 'This command comes too late in the paper', 'Move it before \\begin{document}.'],
  ['Not in outer par mode', 'A figure or table cannot go here', 'Move the figure or table outside the box, footnote or other table around it.'],
  ['Lonely \\item', 'An \\item is outside a list', 'Put the list between \\begin{itemize} and \\end{itemize}.'],
  ['Too many }', 'There is an extra “}”', 'Remove it or add the missing “{” where the text starts.'],
  ['TeX capacity exceeded', 'LaTeX ran out of room', 'Check whether a command calls itself again and again. Undo your last change and try again.'],
]

function explain(message: string, command: string, texts: Texts, linked: string[]): Explanation | undefined {
  if (message.startsWith('Undefined control sequence')) return unknownCommand(command, linked, texts)
  const file = /File [`'"“‘]?([^`'"”’]+?)['`"”’]? (?:not found|is not cached|not in (?:the )?cache)/i.exec(message)
    ?? /I can't find file [`'"]([^`'"]+)/i.exec(message)
  if (file) return missingFile(file[1])
  if (/cache|could not find|couldn't find|not found|not available/i.test(message)) {
    const packageName = /(?:^|[^\w.+/-])([\w.+/-]+\.(?:sty|cls))\b/i.exec(message)
    if (packageName) return missingFile(packageName[1])
  }
  for (const [start, title, help] of advice) {
    if (message.startsWith(start)) return { title, help }
  }

  const ends = /\\begin\{([^}]+)\}(?: on input line \d+)? ended by \\end\{([^}]+)\}/.exec(message)
  if (ends) return { title: `\\begin{${ends[1]}} does not match \\end{${ends[2]}}`, help: `Close \\begin{${ends[1]}} with \\end{${ends[1]}}.` }
  const environment = /^Environment (.+) undefined/.exec(message)
  if (environment) return { title: `LaTeX does not know “${environment[1]}”`, help: 'Check the name after \\begin. Perhaps the paper needs a package for it.' }
  if (/^(Runaway argument|File ended while scanning|Paragraph ended before)/.test(message)) {
    const name = /\\[a-zA-Z@]+/.exec(message)?.[0]
    return { title: `LaTeX could not find the end of ${name ?? 'a command'}`, help: 'Look for a missing “}” or a blank line inside the command.' }
  }
  const character = /^Unicode character (\S+)/.exec(message)
  if (character) return { title: `LaTeX cannot print “${character[1]}”`, help: 'Replace this character with a LaTeX command or use a font that has it.' }
  const defined = /^Command (\\\S+) already defined/.exec(message)
  if (defined) return { title: `The command ${defined[1]} already has a meaning`, help: 'Choose a different name or remove the second definition.' }
  const clash = /^Option clash for package ([^.\s]+)/.exec(message)
  if (clash) return { title: `The package “${clash[1]}” has two sets of options`, help: 'Load the package once with all its options in the same \\usepackage line.' }
  if (/^Emergency stop|no legal \\end|no \\end\{document\}/i.test(message)) {
    return { title: 'LaTeX stopped before the paper was finished', help: 'Check that the main file ends with \\end{document} and that each \\begin has a matching \\end.' }
  }
}

function sourceLine(text: string, line: number) {
  let start = 0
  for (let n = 1; n < line; n++) {
    start = text.indexOf('\n', start) + 1
    if (!start) return
  }
  const end = text.indexOf('\n', start)
  return text.slice(start, end < 0 ? text.length : end)
}

function locate(files: Map<string, string>, file: string, line: number, words: string): FilePlace | null {
  if (!line) return null
  const text = files.get(file)
  const here = text === undefined ? undefined : sourceLine(text, line)
  if (words && !here?.includes(words)) {
    for (const [name, other] of files) {
      if (name !== file && sourceLine(other, line)?.includes(words)) return { file: name, line }
    }
  }
  return here === undefined ? null : { file, line }
}

/** Where the paper loads a package, a layout or a file with sources */
function loadedAt(texts: Texts, wanted: string, isDatabase = false): FilePlace | null {
  for (const { name: file, text } of texts) {
    const load = /%[^\n]*|\\[\\%]|\\(documentclass|usepackage|RequirePackage|bibliography|addbibresource)\s*(?:\[[^\]\\]*\]\s*)?\{([^{}\\]*)\}/g
    for (const match of text.matchAll(load)) {
      if (!match[1] || isDatabase !== /^(?:add)?bib/.test(match[1])) continue
      for (const [part] of match[2].matchAll(/[^,]+/g)) {
        const name = part.trim().replace(/^\.\//, '').replace(/\.bib$/, '')
        if (name !== wanted) continue
        let line = 1
        for (let i = 0; i < match.index; i++) if (text[i] === '\n') line++
        return { file, line }
      }
    }
  }
  return null
}

function bibliography(message: string, texts: Texts, file: string, line?: number) {
  const missing = /I couldn't open database file [`'"]?([^`'"]+?\.bib)/i.exec(message)
  if (missing) {
    const name = missing[1].replace(/^\.\//, '')
    return {
      title: `BibTeX could not open “${name}”`,
      help: 'Check the name of the file and make sure it is in the paper’s folder.',
      place: loadedAt(texts, name.slice(0, -4), true),
    }
  }
  const at = /line (\d+) of file (.+?\.bib)\b/i.exec(message)
  if (at) {
    file = at[2].replace(/^\.\//, '')
    line = Number(at[1])
  }
  if (line && /\.bib$/i.test(file)) {
    const place = { file, line }
    if (message.includes('Repeated entry')) return { title: 'Two references have the same name', help: 'Give each reference its own name.', place }
    return { title: `BibTeX cannot read a reference in “${file}”`, help: 'Check for a missing comma or “}” here or on the line above.', place }
  }
}

interface Notice {
  message: string
  raw: string
  file: string
  line?: number
  words?: string
  command?: string
}

function* logLines(log: string) {
  let start = 0
  let at = 0
  while (at < log.length) {
    const lf = log.indexOf('\n', at)
    let end = lf < 0 ? log.length : lf
    if (log[end - 1] === '\r') end--
    const next = lf < 0 ? log.length : lf + 1
    if (end - at !== 79 || next === log.length) {
      const raw = log.slice(start, end)
      yield { start, end, line: start === at ? raw : raw.replace(/\r?\n/g, '') }
      start = next
    }
    at = next
  }
}

function* notices(log: string, resolve: (path: string) => string) {
  // Count every parenthesis, but keep a stack entry only for a file we can open.
  const open: { file: string; depth: number }[] = []
  let depth = 0
  let pending: Notice | undefined
  let start = 0
  for (const row of logLines(log)) {
    const { line } = row
    if (/^(?:warning:|LaTeX Warning:|Warning--)/i.test(line)) continue
    const bib = line.startsWith("I couldn't open database file") || /---line \d+ of file /.test(line)
    const aborted = !pending && line.startsWith('*** (job aborted, no legal \\end')
    if (line.startsWith('! ') || line.startsWith('Runaway argument?') || bib || aborted) {
      const continuation = pending?.message.startsWith('Runaway argument?') && /^! (?:Paragraph ended|File ended)/.test(line)
      if (pending && !continuation) yield pending
      if (!continuation) start = row.start
      pending = {
        message: line.replace(/^! /, '').slice(0, 1024),
        raw: log.slice(start, Math.min(start + 300, row.end)),
        file: open.at(-1)?.file ?? '',
      }
      continue
    }
    if (pending) {
      const context = /^l\.(\d+)\s*/.exec(line)
      if (context) {
        const words = line.slice(context[0].length).replace(/^\.\.\./, '').trim()
        const command = pending.command ?? /\\[a-zA-Z@]+$/.exec(words)?.[0]
        yield { ...pending, line: Number(context[1]), words, command, raw: log.slice(start, Math.min(start + 300, row.end)) }
        pending = undefined
        continue
      }
      if (!pending.command && pending.message.startsWith('Undefined control sequence')) {
        pending.command = /\\[a-zA-Z@]+$/.exec(line.trimEnd())?.[0]
      }
    }
    for (const token of line.matchAll(/(\(+)(?:"([^"]*)"|([^()\s"]+))?|\)/g)) {
      if (token[0] === ')') {
        if (open.at(-1)?.depth === depth) open.pop()
        if (depth) depth--
      } else {
        depth += token[1].length
        const path = token[2] ?? token[3]
        const file = path && resolve(path)
        if (file) open.push({ file, depth })
      }
    }
  }
  if (pending) yield pending
}

function* reported(said: string, resolve: (path: string) => string) {
  for (const raw of said.split(/\r?\n/)) {
    if (/^(?:warning:|note:|\\)/i.test(raw)) continue // A line that starts with a command is LaTeX’s own code around the mistake.
    const text = raw.replace(/^error:\s*/i, '').slice(0, 1024)
    const at = /^(.+?):(\d+):\s*/.exec(text)
    const file = at ? resolve(at[1]) || at[1].replace(/^\.\//, '') : ''
    const line = Number(at?.[2]) || undefined
    yield { message: text.slice(at?.[0].length ?? 0), raw: raw.slice(0, 300), file, line }
  }
}

function tectonic(message: string, texts: Texts) {
  if (message.includes('this paper needs the outside program biber')) {
    return {
      title: 'This paper needs the program biber',
      help: 'InkScope cannot run it. Use BibTeX: write \\usepackage[backend=bibtex]{biblatex}.',
      place: loadedAt(texts, 'biblatex'),
      onlyHere: true,
    }
  }
  if (message.includes('the paper tried to write outside its folder')) {
    return {
      title: 'The paper tried to write outside its folder',
      help: 'InkScope does not allow this, because a paper from someone else could change your files.',
      place: null,
    }
  }
}

/** Read the log only when the compiler returned no PDF. */
export function paperProblems(made: Pick<CompiledPaper, 'log' | 'said' | 'late'>, texts: Texts, main: string, linked: string[]): PaperProblem[] {
  const problems: PaperProblem[] = []
  const files = new Map(texts.map(({ name, text }) => [name, text]))
  const folder = main.slice(0, main.lastIndexOf('/') + 1)
  function resolve(path: string) {
    const name = path.replaceAll('\\', '/').replace(/^\.\//, '')
    if (files.has(folder + name)) return folder + name
    return files.has(name) ? name : ''
  }
  if (made.late) {
    problems.push({
      title: 'LaTeX needed too long, so InkScope stopped it',
      help: 'Perhaps a command calls itself again and again. Undo your last change and try it again.',
      raw: made.log.slice(-300),
      place: null,
    })
  }

  // Tectonic often repeats the log message with a file and line number.
  const logged = new Map<string, PaperProblem>()
  function add({ message, raw, file, line, words = '', command = '' }: Notice, said: boolean) {
    message = message.replace(/^(?:! )+/, '').replace(/^LaTeX Error:\s*/, '').trim()
    if (!message) return
    const key = message.replace(/\.+$/, '') // Tectonic leaves out the full stop.
    const earlier = said && logged.get(key)
    if (earlier) {
      if (file && line && !earlier.place) {
        earlier.place = { file, line }
        if (earlier.help === seeLog) earlier.help = 'LaTeX stopped at this line.'
      }
      return
    }
    const specific = (said && tectonic(message, texts)) || bibliography(message, texts, file, line)
    if (specific) {
      problems.push({ ...specific, raw })
    } else {
      const explanation = explain(message, command, texts, linked)
      if (said && !explanation && !line) return
      const { missing } = explanation ?? {}
      if (missing && problems.some((problem) => problem.missing === missing)) return // LaTeX and Tectonic say it in other words.
      const input = /on input line (\d+)/.exec(message)
      const place = (missing && loadedAt(texts, missing)) || (said && file && line ? { file, line } : locate(files, file, line ?? Number(input?.[1]), words))
      const title = message.replace(/\.{2,}$/, '.')
      const isEmptyLine = place && message.startsWith('Missing $ inserted') && !files.get(place.file)?.split('\n')[place.line - 1]?.trim()
      problems.push({ raw, place, ...((isEmptyLine ? EMPTY_LINE : explanation) ?? { title, help: place ? 'LaTeX stopped at this line.' : seeLog }) })
    }
    if (!said) logged.set(key, problems.at(-1)!)
  }

  for (const notice of notices(made.log, resolve)) {
    add(notice, false)
    if (problems.length === 5) return problems
  }
  for (const notice of reported(made.said, resolve)) {
    add(notice, true)
    if (problems.length === 5) break
  }
  if (!problems.length) {
    problems.push({ title: 'The paper could not be compiled', help: seeLog, place: null, raw: (made.log || made.said).slice(-300) })
  }
  return problems
}
