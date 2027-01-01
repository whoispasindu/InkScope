import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Latex } from '../../src/manuscript/editor/latexReader.ts'
import { blocksOf } from '../../src/manuscript/editor/visual/blocks.ts'

const blocks = (text) => blocksOf(new Latex(text))
const cut = (text, span) => span && text.slice(span.from, span.to)
const kinds = (text) => blocks(text).map((block) => block.kind)

const PAPER = `\\documentclass{elsarticle}
\\input{generated/results}
\\begin{document}
\\begin{frontmatter}
\\title{Two \\emph{batches}}
\\affiliation{organization={Materials}}
\\begin{abstract}
Short
words.
\\end{abstract}
\\end{frontmatter}

\\section{Results}\\label{sec:r}
% A note
% in two lines
We tested
\\textbf{four} samples.

\\begin{equation}
x = 1
\\end{equation}
where $x$ is
\\[ y \\]
\\begin{itemize}
  \\item One
    more
  \\item Two
  \\begin{enumerate}
    \\item In
  \\end{enumerate}
\\end{itemize}
\\input{sections/more}
\\begin{tikzpicture}
\\draw;
\\end{tikzpicture}
\\bibliographystyle{plain}
\\bibliography{refs,more}
\\end{document}
`

test('a paper is cut into parts that look like one thing in print', () => {
  const found = blocks(PAPER)
  assert.deepEqual(found.map((block) => block.kind), [
    'settings', 'hidden', 'heading', 'heading', 'text', 'hidden', 'hidden', 'heading', 'note', 'text', 'formula', 'text', 'formula',
    'hidden', 'item', 'item', 'hidden', 'item', 'hidden', 'hidden', 'file', 'code', 'hidden', 'books', 'hidden',
  ])
  assert.deepEqual(found.filter((block) => block.kind === 'heading').map((block) => [block.level, cut(PAPER, block.inner)]), [['title', 'Two \\emph{batches}'], ['place', 'Materials'], ['section', 'Results']])
  assert.deepEqual(found.filter((block) => block.kind === 'item').map((block) => [cut(PAPER, block.inner), block.number, block.depth]), [['One\n    more', 0, 1], ['Two', 0, 1], ['In', 1, 2]])
  assert.deepEqual(found.filter((block) => block.kind === 'formula').map((block) => cut(PAPER, block.latex).trim()), ['x = 1', 'y'])
  assert.deepEqual(found.find((block) => block.kind === 'books').written, ['refs', 'more'])
})

test('the parts cover whole lines, and only empty lines are between them', () => {
  for (const text of [PAPER, '', '\n\n', 'a', '\\begin{abstract}', '\\end{itemize}\na', '\\item x\n\n  \\section{a} b', '\\begin{document}', '\\begin{document}\n\n\\end{document}', 'a\n\\begin{itemize}\\item a\\end{itemize}', readFileSync(new URL('../../../fixtures/paper/main.tex', import.meta.url), 'utf8').replaceAll('\r', '')]) {
    let at = 0
    for (const { from, to } of blocks(text)) {
      assert.ok(from >= at && to >= from, text.slice(at, at + 60))
      assert.equal(text.slice(at, from).trim(), '')
      assert.ok((from === 0 || text[from - 1] === '\n') && (to === text.length || text[to] === '\n'))
      at = to
    }
    assert.equal(text.slice(at).trim(), '')
  }
})

test('a title and the authors before the start of the document can be changed', () => {
  const text = '\\documentclass{article}\n\\title{A}\n\\author{B and C}\n\\date{}\n\\begin{document}\n\\maketitle\nHello\n\\end{document}'
  assert.deepEqual(kinds(text), ['settings', 'heading', 'heading', 'settings', 'hidden', 'text', 'hidden'])
})

const FIGURE = '\\begin{figure}[ht]\n  \\centering % middle\n  \\includegraphics[width=\\linewidth]{a.pdf}\n  \\caption{Mean \\meanA{}.}\n  \\label{fig:a}\n\\end{figure}'

test('a simple figure is a card, and one with hidden words stays LaTeX', () => {
  const [figure] = blocks(FIGURE)
  assert.deepEqual([figure.kind, figure.picture, figure.label, cut(FIGURE, figure.inner)], ['figure', 'a.pdf', 'fig:a', 'Mean \\meanA{}.'])
  for (const more of ['Words', '\\includegraphics{b}', '\\caption{b}', '\\vspace{-3cm}', '\\begin{subfigure}{1cm}\\end{subfigure}']) assert.deepEqual(kinds(FIGURE.replace('\\label', `${more}\n\\label`)), ['code'], more)
  assert.deepEqual(kinds(FIGURE.replace('\\caption{', '\\caption[short]{')), ['code'])
  assert.deepEqual(kinds(FIGURE.replace('\\end{figure}', '')), ['text', 'hidden', 'text'])
})

const TABLE = '\\begin{table}[ht]\n\\centering \\caption{In MPa.} \\label{tab:a}\n\\begin{tabular}{l|r}\n\\toprule\nBatch & Mean \\\\ \\hline\nA & \\meanA{} \\\\[2pt] \\cline{1-2}\n{B & C} \\& D & \\\\\n\\bottomrule\n\\end{tabular}\n\\end{table}'

test('a simple table has cells, and a table with joined cells stays LaTeX', () => {
  const [table] = blocks(TABLE)
  assert.deepEqual(table.rows.map((row) => row.map((cell) => cut(TABLE, cell))), [['Batch', 'Mean'], ['A', '\\meanA{}'], ['{B & C} \\& D', '']])
  assert.deepEqual([table.label, cut(TABLE, table.inner), cut(TABLE, table.grid).slice(0, 17)], ['tab:a', 'In MPa.', '\\begin{tabular}{l'])
  for (const [from, to] of [['A & ', '\\multicolumn{2}{c}{A} '], ['A & ', ''], ['A & ', 'A & % no\n'], ['\\end{tabular}', '\\end{tabular} Note.']]) assert.deepEqual(kinds(TABLE.replace(from, to)), ['code'], to)
  const wide = TABLE.replaceAll('{tabular}', '{tabularx}').replace('{l|r}', '{\\textwidth}{l|r}')
  assert.equal(blocks(wide)[0].rows[0].length, 2)
})
