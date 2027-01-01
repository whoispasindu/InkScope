import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Latex } from '../../src/manuscript/editor/latexReader.ts'
import { piecesOf, written } from '../../src/manuscript/editor/visual/pieces.ts'

const read = (text, span = { from: 0, to: text.length }) => piecesOf(new Latex(text), span, (name) => name === 'meanA')
const show = (text) => read(text).pieces.map(({ kind, from, to, ...more }) => [kind, text.slice(from, to), ...Object.values(more)])

test('bold and italic words hide their commands', () => {
  assert.deepEqual(show('a \\textbf{b \\emph{c}}'), [['hidden', '\\textbf{'], ['style', 'b \\emph{c}', 'bold'], ['hidden', '\\emph{'], ['style', 'c', 'italic'], ['hidden', '}'], ['hidden', '}']])
  assert.equal(read('\\textbf{b \\emph{c}}').pairs.length, 2)
  assert.deepEqual(show('\\textbf{a'), [['style', '\\textbf', 'code'], ['style', '{', 'code']])
})

test('numbers, formulas, sources, references and labels are one thing each', () => {
  assert.deepEqual(show('\\meanA{} $x_1$ \\cite[p.~3]{Sun} \\ref{fig:a}\\label{b}'), [
    ['number', '\\meanA{}', 'meanA'], ['formula', '$x_1$', 'x_1', false], ['source', '\\cite[p.~3]{Sun}', 'Sun'], ['reference', '\\ref{fig:a}', 'fig:a'], ['label', '\\label{b}', 'b'],
  ])
  assert.deepEqual(show('\\meanA \\meanAB'), [['number', '\\meanA', 'meanA'], ['style', '\\meanAB', 'code']])
})

test('signs and letters look as in print', () => {
  const letters = (text) => read(text).pieces.map((piece) => piece.letters).join('|')
  assert.equal(letters("5\\,\\% \\& a~b ``c'' 1--2 \\'e \\\"{o} \\c c \\'{\\i} \\o re \\textbackslash{}"), '\u202f|%|&|\u00a0|“|”|–|é|ö|ç|í|ø|\\')
  assert.deepEqual(show('\\o re'), [['letters', '\\o ', 'ø']])
  assert.deepEqual(show('\\constructor \\x{a}'), [['style', '\\constructor', 'code'], ['style', '\\x', 'code'], ['style', '{', 'code'], ['style', '}', 'code']])
})

test('a line end in a paragraph is a space, but not after a comment', () => {
  assert.deepEqual(show('a\n  b % c\nd'), [['letters', '\n  ', ' '], ['style', '% c', 'comment']])
})

test('the abstract shows its name', () => {
  assert.deepEqual(show('\\begin{abstract}\nA\\end{abstract}'), [['name', '\\begin{abstract}', 'Abstract'], ['letters', '\n', ' '], ['hidden', '\\end{abstract}']])
})

test('a part that leaves the span is not shown as a whole', () => {
  const text = '\\textbf{a} \\cite{b}'
  assert.deepEqual(read(text, { from: 0, to: 9 }).pieces.map((piece) => piece.kind), ['style', 'style'])
  for (const piece of read(text, { from: 2, to: 15 }).pieces) assert.ok(piece.from >= 2 && piece.to <= 15)
})

test('typed signs are written for LaTeX', () => {
  assert.equal(written('5 % of A&B, a_b, $3 {x} ~ ^'), '5 \\% of A\\&B, a\\_b, \\$3 \\{x\\} \\textasciitilde{} \\textasciicircum{}')
  assert.equal(written('\\alpha'), '\\alpha')
})
