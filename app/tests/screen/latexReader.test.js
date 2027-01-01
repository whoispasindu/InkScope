import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Latex } from '../../src/manuscript/editor/latexReader.ts'
import { findInFiles, labelsOf, lineOf, lineStart, outlineOf, plainWords, sourcesOf, usesOf } from '../../src/manuscript/editor/paperIndex.ts'
import { processorTime } from './processorTime.js'

const kinds = (text) => new Latex(text).tokens.map((token) => `${token.kind} ${text.slice(token.from, token.to)}`)

test('commands, comments, brackets and formulas have their places', () => {
  assert.deepEqual(kinds('A \\textbf{b} $x_1$ % note\nC\\%'), ['command \\textbf', 'open {', 'close }', 'math $x_1$', 'comment % note', 'command \\%'])
  assert.deepEqual(kinds('\\[ a \\] \\( b \\) $$c$$'), ['math \\[ a \\]', 'math \\( b \\)', 'math $$c$$'])
  const [math] = new Latex('$$c$$').tokens
  assert.deepEqual([math.inner, math.display], [{ from: 2, to: 3 }, true])
})

test('a formula ends in its paragraph, and a mistake hides nothing', () => {
  assert.deepEqual(kinds('5 $ and\n\n$x$'), ['gap \n\n', 'math $x$'])
  assert.deepEqual(kinds('$a \\$ b$'), ['math $a \\$ b$'])
  assert.deepEqual(kinds('$a % $ \n b$'), ['math $a % $ \n b$'])
  assert.deepEqual(kinds('} {a'), ['close }', 'open {'])
})

test('an argument can have spaces and one option before it', () => {
  const words = (text) => {
    const latex = new Latex(text)
    const argument = latex.argument(latex.tokens[0])
    return argument && text.slice(argument.from, argument.to)
  }
  assert.equal(words('\\cite[see][p. 3]{a}'), null)
  assert.equal(words('\\cite[p. {]} 3] {a,b}'), 'a,b')
  assert.equal(words('\\section\n{A {b} c}'), 'A {b} c')
  assert.equal(words('\\section\n\n{A}'), null)
  assert.equal(words('\\section{A'), null)
})

test('environments know their body, also if the author forgot an end', () => {
  const text = '\\begin{a}\\begin{b}x\\end{a}\\end{c}'
  assert.deepEqual(new Latex(text).environments.map(({ name, body }) => [name, text.slice(body.from, body.to)]), [['a', '\\begin{b}x']])
  const both = '\\begin{a}1\\begin{a}2\\end{a}3\\end{a}'
  assert.deepEqual(new Latex(both).environments.map(({ body }) => both.slice(body.from, body.to)), ['1\\begin{a}2\\end{a}3', '2'])
})

test('text that LaTeX prints as it is stays one piece', () => {
  assert.deepEqual(kinds('\\verb|%$| \\url{a%b}'), ['command \\verb', 'code |%$|', 'command \\url', 'open {', 'code a%b', 'close }'])
  assert.ok(kinds('\\begin{verbatim}\n$ % {\n\\end{verbatim}').includes('code \n$ % {\n'))
})

test('a strange text is read fast', () => {
  const elapsed = processorTime(() => {
    for (const piece of ['{', '$ ', '$$ $ ', '\\( ', '\\[x', '\\begin{a}', '\\end{a}', '\\begin{a}\\end{b}', '\n ', '\\x[', '%', '\\url{', '@a{', '\\verb']) {
      const text = piece.repeat(300_000 / piece.length)
      const latex = new Latex(text)
      for (const token of latex.tokens.slice(0, 2000)) latex.argument(token)
      outlineOf([{ name: 'a.tex', text }], 'a.tex')
      sourcesOf(text)
    }
  })
  assert.ok(elapsed < 5000, `${elapsed} ms`)
})

const files = [
  { name: 'main.tex', text: '\\section{One \\meanA{} \\emph{a}~b}\n\\input{parts/two}\n\\input{main}\n\\section*{Last}' },
  { name: 'parts/two.tex', text: 'Text \\meanA{} and \\meanAB.\n\\begin{figure}[ht]\n\\caption{Strength (mean 13). More.}\\label{fig:a}\n\\end{figure}\n\\subsection{In}% \\meanA\n' },
  { name: 'unused.tex', text: '\\section{No}\\label{sec:no}' },
]

test('the outline follows the files that the paper loads', () => {
  assert.deepEqual(outlineOf(files, 'main.tex', { meanA: '13.0' }).map(({ kind, title, depth, file, line }) => [kind, title, depth, file, line]), [
    ['heading', 'One 13.0 a b', 0, 'main.tex', 1], ['figure', 'Strength', 1, 'parts/two.tex', 2], ['heading', 'In', 1, 'parts/two.tex', 5], ['heading', 'Last', 0, 'main.tex', 4],
  ])
})

test('labels, uses of a number, and words in all files', () => {
  assert.deepEqual(labelsOf(files), ['fig:a', 'sec:no'])
  assert.deepEqual(usesOf('meanA', files).map(({ file, line }) => [file, line]), [['main.tex', 1], ['parts/two.tex', 1]])
  const found = findInFiles('SECTION{', files, 2)
  assert.deepEqual([found.places.map(({ file, line, words }) => [file, line, words]), found.more], [[['main.tex', 1, '\\section{One \\meanA{} \\emph{a}~b}'], ['parts/two.tex', 5, '\\subsection{In}% \\meanA']], 1])
  assert.equal(findInFiles('', files).places.length, 0)
})

test('lines and positions', () => {
  assert.deepEqual([lineOf('a\nb\nc', 2), lineOf('a\nb', 1), lineStart('a\nb\nc', 3), lineStart('a', 9)], [2, 1, 4, 0])
  const latex = new Latex('5 \\% of \\textbf{all}\\label{x} $n$ \\unknown{it}')
  assert.equal(plainWords(latex, { from: 0, to: latex.text.length }), '5 % of {all} n {it}'.replaceAll(/[{}]/g, ''))
})

test('the entries of a .bib file', () => {
  const text = '@article{Sun2012,\n author = {Sun, J.-Y. and {others}},\n title="Highly, stretchable {H}ydrogels",\n journal = {Nature}, year = 2012 }\n@string{x = {y}}\n% @book{no, title={No}}\n@Book{Two, title = {T}}'
  assert.deepEqual(sourcesOf(text), [
    { key: 'Sun2012', author: 'Sun, J.-Y. and others', title: 'Highly, stretchable Hydrogels', where: 'Nature', year: '2012' },
    { key: 'Two', author: '', title: 'T', where: '', year: '' },
  ])
})
