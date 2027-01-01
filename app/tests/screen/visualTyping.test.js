import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { history, undo } from '@codemirror/commands'
import { EditorState, Transaction } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import { factsField, latexField, setFacts } from '../../src/manuscript/editor/paperFacts.ts'
import { visualField } from '../../src/manuscript/editor/visual/visualField.ts'
import { visualKeys } from '../../src/manuscript/editor/visual/visualKeys.ts'
import { cutsFor, pastedText, visualRules } from '../../src/manuscript/editor/visual/visualRules.ts'

const FACTS = { numbers: { meanA: { value: '13.0', what: 'Mean of batch A' }, meanB: { value: '17.5', what: 'Mean of batch B' } }, graphs: {}, labels: [], sources: [], cited: [], isLatex: true }

/** An editor without a window. “|” is the cursor, and two of them choose the text between them. */
function open(text) {
  const [before, chosen, after] = text.split('|')
  const view = {
    state: EditorState.create({ doc: text.replaceAll('|', ''), extensions: [history(), factsField, latexField, visualField, visualRules, visualKeys] }),
    dispatch(...specs) {
      view.state = (specs[0] instanceof Transaction ? specs[0] : view.state.update(...specs)).state
    },
  }
  view.dispatch({ effects: setFacts.of(FACTS), selection: { anchor: before.length, head: before.length + (after === undefined ? 0 : chosen.length) } })
  const keys = view.state.facet(keymap).flat()
  return {
    view,
    press(...names) {
      for (const name of names) keys.find((key) => key.key === name).run(view)
      return this
    },
    type(words) {
      for (const letter of words) {
        const { from, to } = view.state.selection.main
        view.dispatch({ changes: { from, to, insert: letter }, selection: { anchor: from + 1 }, userEvent: 'input.type' })
      }
      return this
    },
    paste(words) {
      const insert = pastedText(words, view.state)
      const { from, to } = view.state.selection.main
      view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.paste' })
      return this
    },
    get shown() {
      const { from, to } = view.state.selection.main
      const now = view.state.doc.toString()
      return from === to ? `${now.slice(0, from)}|${now.slice(from)}` : `${now.slice(0, from)}|${now.slice(from, to)}|${now.slice(to)}`
    },
  }
}
const check = (start, act, end) => assert.equal(act(open(start)).shown, end, start)

test('typed signs are written for LaTeX, but not in code and formulas', () => {
  check('Of |', (e) => e.type('5 % & a_b'), 'Of 5 \\% \\& a\\_b|')
  check('Of $x|$', (e) => e.type('_1%$'), 'Of $x_1\\%\\$|$')
  check('\\begin{tikzpicture}\n|\n\\end{tikzpicture}', (e) => e.type('{%'), '\\begin{tikzpicture}\n{%|\n\\end{tikzpicture}')
  check('A |', (e) => e.type('\\% \\emph{b}c'), 'A \\% \\emph{b}|c'.replace('}|c', '}c|'))
  check('A |', (e) => e.type('\\cite{a_b} c_'), 'A \\cite{a_b} c\\_|')
  check('A |', (e) => e.type('{b}'), 'A \\{b\\}|')
})

test('a new paragraph gets its empty lines', () => {
  check('One|\n\nTwo', (e) => e.press('Enter').type('New'), 'One\n\nNew|\n\nTwo')
  check('One | two', (e) => e.press('Enter'), 'One \n\n|two')
  check('a \\textbf{b|c} d', (e) => e.press('Enter'), 'a \\textbf{b}\n\n\\textbf{|c} d')
  check('|One', (e) => e.press('Enter').type('New'), 'New|\n\nOne')
  check('\\section{On|e}\nText', (e) => e.press('Enter').type('New'), '\\section{One}\n\nNew|\n\nText')
  check('\\section{|One}', (e) => e.press('Enter').type('New'), 'New|\n\n\\section{One}')
})

test('Backspace joins paragraphs and makes normal text of a heading', () => {
  check('One\n\n\n|Two', (e) => e.press('Backspace'), 'One\n|Two')
  check('One|\n\nTwo', (e) => e.press('Delete'), 'One|\nTwo')
  check('\\section{|One}', (e) => e.press('Backspace'), '|One')
  check('a \\textbf{bc}|', (e) => e.press('Backspace'), 'a \\textbf{b|}')
  check('a \\textbf{b}|', (e) => e.press('Backspace'), 'a |')
  check('One\n\n\\[ x \\]\n\n|Two', (e) => e.press('Backspace'), 'One\n\n|\\[ x \\]|\n\nTwo')
  check('One\n\n\\[ x \\]\n\n|Two', (e) => e.press('Backspace', 'Backspace'), 'One\n\n|\n\nTwo')
})

const LIST = 'A\n\\begin{itemize}\n  \\item one\n  \\item two\n\\end{itemize}\nB'
const at = (words) => LIST.replace(words, `${words}|`)
test('a list keeps its commands', () => {
  check(at('two'), (e) => e.press('Enter').type('three'), 'A\n\\begin{itemize}\n  \\item one\n  \\item two\n  \\item three|\n\\end{itemize}\nB')
  check(at('two'), (e) => e.press('Enter', 'Enter').type('C'), 'A\n\\begin{itemize}\n  \\item one\n  \\item two\n\\end{itemize}\n\nC|\n\nB')
  check(at('\\item '), (e) => e.press('Backspace'), 'A\n|one\n\n\\begin{itemize}\n  \\item two\n\\end{itemize}\nB')
  check(LIST.replace('two', '|two'), (e) => e.press('Backspace'), 'A\n\\begin{itemize}\n  \\item one\n|two\n\\end{itemize}\nB')
  check('\\begin{enumerate}\n\\item |a\n\\end{enumerate}', (e) => e.press('Backspace'), '|a')
  check('\\begin{enumerate}\n\\item |\n\\end{enumerate}', (e) => e.press('Enter'), '|')
  check(LIST.replace('A', '|A').replace('one', 'o|ne'), (e) => e.press('Backspace'), '|\n\\begin{itemize}\n  \\item ne\n  \\item two\n\\end{itemize}\nB')
})

const FIGURE = 'A\n\n\\begin{figure}\n  \\includegraphics{a}\n  \\caption{Mean \\meanA{}.}\n\\end{figure}\n\nB'
test('a figure goes only as a whole', () => {
  check(FIGURE.replace('Mean', '|Mean'), (e) => e.press('Backspace'), FIGURE.replace('Mean', '|Mean'))
  check(FIGURE.replace('A', '|A').replace('Mean', 'Me|an'), (e) => e.press('Backspace'), FIGURE.replace('A\n\n', '|\n').replace('Mean', 'an'))
  check(FIGURE.replace('A', '|A').replace('B', 'B|'), (e) => e.press('Backspace'), '|')
  check(FIGURE.replace('Mean', 'Me|an'), (e) => e.press('Enter').type('C'), FIGURE.replace('\n\nB', '\n\nC|\n\nB'))
  check(FIGURE.replace('B', '|B'), (e) => e.press('Backspace'), FIGURE.replace('\\begin', '|\\begin').replace('\\end{figure}', '\\end{figure}|'))
})

test('pasted words are written for LaTeX, and pasted LaTeX stays', () => {
  check('A |', (e) => e.paste('5 %\r\nof B\r\n\r\nC'), 'A 5 \\% of B\n\nC|')
  check('A |', (e) => e.paste('\\emph{b} 5\\%\nc'), 'A \\emph{b} 5\\% c|')
  check('\\section{A |}', (e) => e.paste('b\n\nc_d'), '\\section{A b c\\_d|}')
})

test('undo brings back exactly the text from before', () => {
  const editor = open(FIGURE.replace('A', '|A').replace('Mean', 'Me|an')).press('Backspace')
  undo(editor.view)
  assert.equal(editor.view.state.doc.toString(), FIGURE)
})

test('random typing never breaks the frame of a paper', () => {
  const paper = readFileSync(new URL('../../../fixtures/paper/main.tex', import.meta.url), 'utf8').replaceAll('\r', '')
  const text = `\\documentclass{article}\n\\title{A \\emph{b} c}\n\\begin{document}\n\\maketitle\n\\begin{abstract}\nShort.\n\\end{abstract}\n${LIST}\n\n${FIGURE}\n\n\\section{One}\\label{a}\nText \\textbf{bold \\emph{both}} and \\meanA{} $x_1$ \\cite{b}.\n\n\\begin{equation}\n  x\n\\end{equation}\n\n\\begin{table}\n\\caption{T}\n\\begin{tabular}{l}\na \\\\\n\\end{tabular}\n\\end{table}\n\\bibliography{refs}\n\\end{document}\n`
  let seed = 7
  const random = (most) => (seed = (seed * 48271) % 2147483647) % most
  for (const start of [text, paper]) {
    let editor = open(`|${start}`)
    const settings = start.slice(0, start.indexOf('\\title') < 0 ? start.indexOf('\\begin{document}') : start.indexOf('\\title'))
    for (let step = 0; step < 4000; step++) {
      const { doc } = editor.view.state
      if (step % 60 === 59) editor = open(`|${start}`)
      if (random(3) === 0) editor.view.dispatch({ selection: { anchor: random(doc.length + 1) } })
      if (random(6) === 0) editor.view.dispatch({ selection: { anchor: random(doc.length + 1), head: random(doc.length + 1) } })
      const before = editor.shown
      const act = random(5)
      if (act === 0) editor.press('Backspace')
      else if (act === 1) editor.press('Delete')
      else if (act === 2) editor.press('Enter')
      else editor.type('a %'[random(3)])
      const now = editor.view.state.doc.toString()
      const where = `step ${step}, act ${act}: ${before}\n=====\n${now}`
      const latex = editor.view.state.field(latexField)
      assert.ok(now.startsWith(settings) && now.includes('\\begin{document}\n') && now.includes('\\end{document}'), where)
      assert.ok(latex.tokens.every((token) => (token.kind !== 'open' && token.kind !== 'close') || token.pair >= 0), where)
      assert.equal(now.match(/\\begin\{/g).length, latex.environments.length, where)
      assert.equal(now.match(/\\end\{/g).length, latex.environments.length, where)
      for (const { name, body } of latex.environments) if (name === 'itemize') assert.match(now.slice(body.from, body.to), /^\s*\\item/, where)
    }
  }
})

test('one bracket never goes alone', () => {
  const { view } = open('|a \\textbf{bc} d')
  assert.deepEqual(cutsFor(view.state, { from: 0, to: 11 }, false), [{ from: 0, to: 2 }, { from: 2, to: 10 }, { from: 10, to: 11 }, { from: 12, to: 13 }])
})
