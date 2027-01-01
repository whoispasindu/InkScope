import assert from 'node:assert/strict'
import { test } from 'node:test'
import { paperProblems } from '../../src/manuscript/editor/latexProblems.ts'

function problems(log, files = {}, linked = [], said = '', late = false) {
  const texts = Object.entries(files).map(([name, text]) => ({ name, text }))
  return paperProblems({ log, said, late }, texts, 'main.tex', linked)
}

test('the unknown command is at the end of the first line, before the rest of the formula', () => {
  const text = 'Batch B was significantly stronger, with \\meanBB'
  const rest = '{} $\\pm$ \\sdB{} MPa'
  const raw = '! Undefined control sequence.\nl.7 ' + text
  const log = '(main.tex (generated/results.tex) (./sections/methods.tex [1]\n' + raw + '\n     ' + rest
  const files = { 'main.tex': '\n'.repeat(6) + 'other', 'sections/methods.tex': '\n'.repeat(6) + text + rest }
  assert.deepEqual(problems(log, files, ['meanB', 'sdB']), [{
    title: 'LaTeX does not know \\meanBB',
    help: 'Perhaps you meant \\meanB.',
    fix: { from: '\\meanBB', to: '\\meanB' },
    place: { file: 'sections/methods.tex', line: 7 },
    raw,
  }])
})

function typo(name, linked = [], definitions = '') {
  return problems('! Undefined control sequence.\nl.1 \\alpha \\' + name, { 'commands.tex': definitions }, linked)[0]
}

test('case, insertions, removals, substitutions, linked ties and the distance limit', () => {
  assert.equal(typo('MEANb', ['meanC', 'meanB']).fix.to, '\\meanB')
  assert.equal(typo('secton').fix.to, '\\section')
  assert.equal(typo('textbff').fix.to, '\\textbf')
  assert.equal(typo('includegraphix').fix.to, '\\includegraphics')
  assert.equal(typo('sectiom', ['sectiox']).fix.to, '\\sectiox')
  assert.equal(typo('abcxyz', ['abcxAB']).fix.to, '\\abcxAB')
  assert.equal(typo('abcxy', ['abcAB']).fix, undefined)
  const unknown = typo('unlikelycommand')
  assert.equal(unknown.help, 'Is the name right? Perhaps the paper needs a package for it.')
  assert.equal(unknown.fix, undefined)
})

test('suggest names defined by the paper, skipping comments', () => {
  for (const code of ['\\newcommand{\\myData}', '\\renewcommand* { \\myData }', '\\providecommand\\myData', '\\DeclareMathOperator*{\\myData}', '\\def\\myData#1']) {
    const result = typo('myDat', [], '% \\def\\myDot{}\n' + code + '{}')
    assert.deepEqual(result.fix, { from: '\\myDat', to: '\\myData' })
  }
  assert.equal(typo('myDat', [], '% \\def\\myData{}').fix, undefined)
})

test('an inner paper file stays open through a package and closes before the next error', () => {
  const files = { 'main.tex': 'same', 'part one.tex': 'same' }
  const log = '(./main.tex ("./part one.tex" (a.sty (b.sty))\n! Missing $ inserted.\nl.1 same\n)\n! Missing } inserted.\nl.1 same'
  assert.deepEqual(problems(log, files).map((p) => p.place), [{ file: 'part one.tex', line: 1 }, { file: 'main.tex', line: 1 }])
})

test('unbalanced parentheses and a shortened context can point back to another file', () => {
  const files = { 'main.tex': 'first\nOther words', 'part.tex': 'first\nSeveral words here \\meanBB{}' }
  const log = '(main.tex (part.tex text ))\n! Undefined control sequence.\nl.2 ...words here \\meanBB'
  assert.deepEqual(problems(log, files)[0].place, { file: 'part.tex', line: 2 })
})

test('use the folder of the main file and check the line where a list began', () => {
  const log = '(./main.tex (./sections/results.tex\n! LaTeX Error: \\begin{itemize} on input line 2 ended by \\end{document}.'
  const name = 'paper/sections/results.tex'
  const texts = [{ name, text: 'first\n\\begin{itemize}' }]
  const [problem] = paperProblems({ log, said: '', late: false }, texts, 'paper/main.tex', [])
  assert.deepEqual(problem.place, { file: name, line: 2 })
})

test('with no match use the innermost file only if that line exists', () => {
  const files = { 'main.tex': 'line\nnext', 'part.tex': 'one' }
  for (const words of ['different', '', '...']) {
    const log = '(main.tex (part.tex\n! Missing number.\nl.1 ' + words + '\n! Missing number.\nl.2 ' + words
    assert.deepEqual(problems(log, files).map((p) => p.place), [{ file: 'part.tex', line: 1 }, null])
  }
  assert.equal(problems('! Missing number.\nl.1', files)[0].place, null)
})

test('join 79-character lines in paths, messages and context, preserving the raw log', () => {
  const wrap = (line) => line.match(/.{1,79}/g).join('\r\n')
  const name = 'sections/' + 'x'.repeat(90) + '.tex'
  const words = 'x'.repeat(72) + '\\textbff'
  const error = "! LaTeX Error: File `" + 'a'.repeat(65) + ".sty' not found."
  const log = [wrap('("./' + name + '"'), wrap(error), 'l.1', '! Undefined control sequence.', wrap('l.1 ' + words)].join('\r\n')
  const [missing, unknown] = problems(log, { [name]: words })
  assert.equal(missing.missing, 'a'.repeat(65))
  assert.deepEqual(missing.place, { file: name, line: 1 })
  assert.ok(missing.raw.startsWith(wrap(error)))
  assert.equal(unknown.fix.to, '\\textbf')
})

test('missing packages and layouts use their names without the extension', () => {
  for (const [file, what] of [['chemfig.sty', 'package'], ['chemfig.cls', 'layout']]) {
    const raw = "! LaTeX Error: File `" + file + "' not found."
    assert.deepEqual(problems(raw), [{
      title: 'The ' + what + ' chemfig is not on this computer',
      help: 'InkScope comes with the packages that most papers use. This one must come from the internet once.',
      missing: 'chemfig', place: null, raw,
    }])
  }
  for (const file of ['figures/a.png', 'chapters/part one.tex']) {
    const [problem] = problems("! LaTeX Error: File `" + file + "' not found.")
    assert.equal(problem.title, 'The file ' + file + ' is not there')
    assert.equal(problem.help, 'Is the name right? LaTeX looks in the folder of your main file.')
    assert.ok(!('missing' in problem))
  }
})

test('Tectonic can give just the error with a file and line, or repeat the log', () => {
  const message = "LaTeX Error: File `musixtex.sty' not found."
  const said = 'warning: main.tex:1: ' + message + '\nerror: ./main.tex:2: ' + message
  for (const log of ['', '(main.tex\n! ' + message]) {
    const result = problems(log, { 'main.tex': '\n\\usepackage{musixtex}' }, [], said)
    assert.equal(result.length, 1)
    assert.equal(result[0].missing, 'musixtex')
    assert.deepEqual(result[0].place, { file: 'main.tex', line: 2 })
  }
  assert.equal(problems('', {}, [], 'error: file "chemfig.sty" is not in the cache (--only-cached)')[0].missing, 'chemfig')
})

test('common mistakes give a plain title and a specific thing to check', () => {
  const cases = [
    ['Missing $ inserted.', '“$”', 'formula'],
    ['Missing } inserted.', '“}”', 'opening'],
    ['Missing { inserted.', '“{”', 'starts'],
    ['Extra }, or forgotten $.', 'extra “}”', 'formula'],
    ['Extra alignment tab has been changed to \\cr.', 'columns', '“&”'],
    ['Misplaced alignment tab character &.', '“&”', '\\&'],
    ['LaTeX Error: \\begin{itemize} on input line 12 ended by \\end{document}.', '\\end{document}', '\\end{itemize}'],
    ['LaTeX Error: \\begin{table} ended by \\end{figure}.', '\\begin{table}', '\\end{table}'],
    ['LaTeX Error: Environment picturebox undefined.', '“picturebox”', '\\begin'],
    ['File ended while scanning use of \\textbf.', '\\textbf', '“}”'],
    ['Paragraph ended before \\section was complete.', '\\section', '“}”'],
    ['LaTeX Error: Missing \\begin{document}.', '\\begin{document}', 'before'],
    ['Illegal parameter number in definition of \\foo.', '“#”', '\\#'],
    ['Double superscript.', 'raised', 'x^{ab}'],
    ['Double subscript.', 'lower', 'x_{ab}'],
    ['Missing number, treated as zero.', 'number', '2 cm'],
    ['Illegal unit of measure (pt inserted).', 'length', '10 pt'],
    ['LaTeX Error: Unicode character ≠ (U+2260) not set up for use with LaTeX.', '“≠”', 'font'],
    ['LaTeX Error: Command \\demo already defined.', '\\demo', 'different name'],
    ['LaTeX Error: Can be used only in preamble.', 'too late', '\\begin{document}'],
    ['LaTeX Error: Option clash for package geometry.', '“geometry”', '\\usepackage'],
    ['LaTeX Error: Not in outer par mode.', 'figure', 'outside'],
    ['LaTeX Error: Lonely \\item--perhaps a missing list environment.', '\\item', '\\begin{itemize}'],
    ["Too many }'s.", '“}”', '“{”'],
    ['Emergency stop.\n<*> ./main.tex', 'stopped', '\\end{document}'],
    ['No \\end{document} found.', 'stopped', '\\end{document}'],
    ['TeX capacity exceeded, sorry [input stack size=10000].', 'room', 'itself'],
  ]
  for (const [error, title, help] of cases) {
    const [problem] = problems('! ' + error)
    assert.ok(problem.title.includes(title), error + ' gave ' + problem.title)
    assert.ok(problem.help.includes(help), error + ' gave ' + problem.help)
  }
})

test('a runaway argument and its explanation describe one mistake', () => {
  const raw = 'Runaway argument?\n{Heading\n! Paragraph ended before \\section was complete.\nl.2'
  const result = problems('(main.tex\n' + raw, { 'main.tex': '\\section{Heading\n\nText' })
  assert.equal(result.length, 1)
  assert.match(result[0].title, /\\section/)
  assert.deepEqual(result[0].place, { file: 'main.tex', line: 2 })
  assert.equal(result[0].raw, raw)
  assert.match(problems('Runaway argument?')[0].help, /missing “}”/)
  assert.match(problems('*** (job aborted, no legal \\end found)')[0].help, /\\end\{document\}/)
})

test('a timeout comes first, then the first four errors in log order', () => {
  const log = Array.from({ length: 8 }, (_, i) => '! Error ' + i).join('\n')
  const result = problems(log, {}, [], '', true)
  assert.equal(result.length, 5)
  assert.equal(result[0].title, 'LaTeX needed too long, so InkScope stopped it')
  assert.equal(result[0].help, 'Perhaps a command calls itself again and again. Undo your last change and try it again.')
  assert.equal(result[0].place, null)
  assert.deepEqual(result.slice(1).map((p) => p.title), ['Error 0', 'Error 1', 'Error 2', 'Error 3'])
})

test('biber points to the line loading biblatex and an outside write has no line', () => {
  const files = { 'main.tex': '% \\usepackage{biblatex}\n\\usepackage[backend=biber]{biblatex}' }
  const raw = 'error: this paper needs the outside program biber'
  assert.deepEqual(problems('', files, [], raw), [{
    title: 'This paper needs the program biber',
    help: 'InkScope cannot run it. Use BibTeX: write \\usepackage[backend=bibtex]{biblatex}.',
    place: { file: 'main.tex', line: 2 }, raw, onlyHere: true,
  }])
  const outside = 'error: the paper tried to write outside its folder: `../notes`'
  assert.deepEqual(problems('', files, [], outside), [{
    title: 'The paper tried to write outside its folder',
    help: 'InkScope does not allow this, because a paper from someone else could change your files.',
    place: null, raw: outside,
  }])
})

test('BibTeX points to a reference or the line asking for a missing file', () => {
  const files = { 'main.tex': 'text\n\\bibliography{other,refs}' }
  for (const fromLog of [true, false]) {
    function bib(message) {
      return problems(fromLog ? message : '', files, [], fromLog ? '' : 'error: ' + message)[0]
    }
    const missing = bib("I couldn't open database file refs.bib")
    assert.match(missing.title, /refs\.bib/)
    assert.deepEqual(missing.place, { file: 'main.tex', line: 2 })
    const syntax = bib("I was expecting a `,' or a `}'---line 5 of file refs.bib")
    assert.match(syntax.help, /comma/)
    assert.deepEqual(syntax.place, { file: 'refs.bib', line: 5 })
    assert.match(bib('Repeated entry---line 2 of file refs.bib').title, /same name/)
  }
  const [reference] = problems('', files, [], 'error: refs.bib:5: Repeated entry')
  assert.match(reference.title, /same name/)
  assert.deepEqual(reference.place, { file: 'refs.bib', line: 5 })
})

test('keep unknown error text, ignore warnings, and limit the raw excerpt', () => {
  const result = problems('(main.tex\nLaTeX Warning: check this\n! LaTeX Error: New problem...\nl.1 start\n! Package xy Error: Oh dear.', { 'main.tex': 'start' })
  assert.equal(result.length, 2)
  assert.equal(result[0].title, 'New problem.')
  assert.equal(result[0].help, 'LaTeX stopped at this line.')
  assert.equal(result[1].title, 'Package xy Error: Oh dear.')
  assert.equal(result[1].help, 'Look at the LaTeX log to see why.')
  assert.equal(problems('! ' + 'x'.repeat(1000))[0].raw.length, 300)
})

test('empty, warning-only and strange 4 MB logs give one general problem', () => {
  for (const char of ['', '(', '!', 'a']) {
    const result = problems(char.repeat(4 * 1024 * 1024), {}, [], 'warning: Missing $ inserted.')
    assert.equal(result.length, 1)
    assert.equal(result[0].title, 'The paper could not be compiled')
    assert.equal(result[0].help, 'Look at the LaTeX log to see why.')
    assert.equal(result[0].place, null)
    assert.ok(result[0].raw.length <= 300)
  }
})

test('a command definition at the end of a large paper is still found', () => {
  const text = 'a'.repeat(30 * 1024 * 1024 - 100) + '\n\\newcommand{\\sampleData}{}'
  assert.equal(typo('sampleDta', [], text).fix.to, '\\sampleData')
})

test('the same mistake in the words of Tectonic is not shown again', () => {
  const files = { 'main.tex': 'a \\meanBB{}' }
  const found = problems('(main.tex\n! Undefined control sequence.\nl.1 a \\meanBB', files, ['meanB'], 'error: main.tex:1: Undefined control sequence\n! Undefined control sequence.\n')
  assert.deepEqual(found.map(({ title }) => title), ['LaTeX does not know \\meanBB'])
})

test('an empty line in a formula is not a missing dollar', () => {
  const files = { 'main.tex': '\\begin{equation}\n  \n\\end{equation}' }
  const [found] = problems('(main.tex\n! Missing $ inserted.\n<inserted text>\n                $\nl.2 \n', files)
  assert.match(found.title, /empty line/)
  assert.equal(found.place.line, 2)
})

test('a missing package is listed once, at the line that loads it', () => {
  const files = { 'main.tex': '\\documentclass{article}\n\\usepackage{amsmath, tikz-feynman}\n\n\\begin{document}' }
  const error = "LaTeX Error: File `tikz-feynman.sty' not found."
  const found = problems(`(main.tex\n! ! ${error}.\n\\@missingfileerror ...or: File \`#1.#2' not found.}\n\nl.3 \n`, files, [], `error: main.tex:3: ! ${error}\n! ! ${error}.\n\\@missingfileerror ...or: File \`#1.#2' not found.}\nerror: main.tex:3: ${error}`)
  assert.deepEqual(found.map(({ missing, place }) => [missing, place]), [['tikz-feynman', { file: 'main.tex', line: 2 }]])
})
