import assert from 'node:assert/strict'
import { test } from 'node:test'
import { undo } from '@codemirror/commands'
import { EQUATION, figureIn, insertLines, insertShort, insertSign, levelAt, numberAt, POINTS, setLevel, tableIn, toggleStyle } from '../../src/manuscript/editor/editorCommands.ts'
import { open } from './textInEditor.js'

const checkIn = (kind) => (start, command, end) => assert.equal(open(start, kind).run(command).shown, end, `${kind}: ${start}`)
const inCode = checkIn('code')
const inVisual = checkIn('visual')
const inBoth = (...values) => [inCode, inVisual].forEach((check) => check(...values))
const bold = toggleStyle('bold')
const italic = toggleStyle('italic')

test('bold and italic go on and off', () => {
  inBoth('a |b c| d', bold, 'a \\textbf{|b c|} d')
  inBoth('a \\textbf{|b c|} d', bold, 'a |b c| d')
  inBoth('a |\\textbf{b}| c', bold, 'a |b| c')
  inBoth('a \\textbf{b |c| d} e', bold, 'a \\textbf{b }|c|\\textbf{ d} e')
  inBoth('a |b \\textbf{c} d| e', bold, 'a \\textbf{|b c d|} e')
  inBoth('a \\textit{|b|} d', italic, 'a |b| d')
  inBoth('a | b| c', bold, 'a  \\textbf{|b|} c')
  inBoth('a | c', italic, 'a \\emph{|} c')
  inBoth('a \\textbf{b|c} d', bold, 'a b|c d')
  inBoth('a \\textbf{bc|} d', bold, 'a \\textbf{bc}| d')
  inBoth('a \\textbf{|} d', bold, 'a | d')
})

test('bold never breaks a pair of brackets, a paragraph or a formula', () => {
  inCode('a |b \\emph{c| d}', bold, 'a \\textbf{|b} \\emph{\\textbf{c|} d}')
  inCode('|One\n\nTwo| more', bold, '\\textbf{|One}\n\n\\textbf{Two|} more')
  inCode('\\section{|One}\nTwo| more', bold, '\\section{\\textbf{|One}}\n\\textbf{Two|} more')
  inVisual('\\begin{itemize}\n  \\item |one\n  \\item two|\n\\end{itemize}', bold, '\\begin{itemize}\n  \\item \\textbf{|one}\n  \\item \\textbf{two|}\n\\end{itemize}')
  inBoth('Of |$x_1| + 2$ now', bold, 'Of \\textbf{|$x_1 + 2$|} now')
  inBoth('Of $x|_1$', bold, 'Of $x|_1$')
  inCode('|a % b} c\nd|', bold, '\\textbf{|a} % b} c\n\\textbf{d|}')
})

test('a paragraph becomes a heading and normal text again', () => {
  inVisual('One\ntw|o\n\nThree', setLevel('section'), '\\section{One tw|o}\n\nThree')
  inCode('One\ntw|o\nThree', setLevel('subsection'), 'One\n\\subsection{tw|o}\nThree')
  inBoth('\\section{O|ne}\\label{a}\nText', setLevel('text'), 'O|ne\\label{a}\n\nText')
  inBoth('\\section*{O|ne}', setLevel('subsubsection'), '\\subsubsection*{O|ne}')
  assert.equal(open('One|\n\nTwo').press('Enter').run(setLevel('section')).shown, 'One\n\n\\section{|}\n\nTwo')
  inBoth('\\caption{A|}', (view) => assert.equal(levelAt(view.state), 'text'), '\\caption{A|}')
  assert.equal(levelAt(open('\\begin{itemize}\n\\item a|\n\\end{itemize}').view.state), null)
  assert.equal(levelAt(open('\\subsection{a|}').view.state), 'subsection')
})

test('signs and short commands', () => {
  inBoth('Of |', insertSign('alpha'), 'Of $\\alpha$|')
  inBoth('Of $x|$', insertSign('alpha'), 'Of $x\\alpha |$')
  inBoth('\\begin{equation}\n  x|\n\\end{equation}', insertSign('pm'), '\\begin{equation}\n  x\\pm |\n\\end{equation}')
  inBoth('See |this| now', insertShort('\\cite{Sun2012}'), 'See \\cite{Sun2012}| now')
})

test('whole lines go to a place where LaTeX allows them', () => {
  const equation = '\\begin{equation}\n  |x = y|\n\\end{equation}'
  inVisual('One\nt|wo\n\nThree', insertLines(EQUATION), `One\ntwo\n${equation}\n\nThree`)
  inCode('One|\ntwo', insertLines(EQUATION), `One\n${equation}\ntwo`)
  assert.equal(open('One|\n\nTwo').press('Enter').run(insertLines(POINTS)).shown, 'One\n\n\\begin{itemize}\n  \\item |\n\\end{itemize}\n\nTwo')
  const table = open('\\begin{itemize}\n  \\item a|\n\\end{itemize}\nB')
  table.run((view) => insertLines(tableIn(view.state))(view))
  assert.match(table.shown, /^\\begin\{itemize\}\n {2}\\item a\n\\end\{itemize\}\n\n\\begin\{table\}\[ht\]\n {2}\\centering\n {2}\\caption\{New table\|\}\n {2}\\label\{tab:new-2\}[^]*\\end\{table\}\n\nB$/)
  table.run(undo)
  assert.equal(table.view.state.doc.toString(), '\\begin{itemize}\n  \\item a\n\\end{itemize}\nB')
  const figure = open('\\section{A|}\nB')
  figure.run((view) => insertLines(figureIn(view.state, 'strength', 'Strength, 5% | new'))(view))
  assert.match(figure.shown, /^\\section\{A\}\n\n\\begin\{figure\}\[ht\][^]*\\includegraphics\{generated\/figures\/strength\.pdf\}\n {2}\\caption\{Strength, 5\\% \\textbar\{\} new\.\|\}\n {2}\\label\{fig:strength\}\n\\end\{figure\}\n\nB$/)
})

test('the linked number at the cursor', () => {
  for (const text of ['Of \\mea|nA{} now', 'Of |\\meanA{}| now', 'Of \\meanA{}| now']) assert.equal(numberAt(open(text, 'code').view.state), 'meanA', text)
  for (const text of ['O|f \\meanA{}', 'Of \\meanA{} n|ow', 'Of \\alpha|', 'Of \\emph{|}', 'Of |\\meanA{} now|']) assert.equal(numberAt(open(text, 'code').view.state), '', text)
})
