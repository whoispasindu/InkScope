import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CompletionContext } from '@codemirror/autocomplete'
import { setFacts } from '../../src/manuscript/editor/paperFacts.ts'
import { suggestionsAt } from '../../src/manuscript/editor/suggestions.ts'
import { FACTS, open } from './textInEditor.js'

const FULL = {
  ...FACTS, labels: ['fig:strength', 'tab:new'], graphs: { 'generated/figures/strength.pdf': 'a.pdf' },
  citable: [{ key: 'Sun2012', title: 'Tough hydrogels', item: '' }, { key: 'Gong2010', title: 'Gong', item: '' }],
}

/** Opens a text with the cursor at “|”, and can take one of the suggestions. */
function suggest(text, facts = FULL) {
  const editor = open(text, 'code')
  const { view } = editor
  view.dispatch({ effects: setFacts.of(facts) })
  const { head } = view.state.selection.main
  const answer = suggestionsAt(new CompletionContext(view.state, head, false))
  return {
    names: answer?.options.map(({ label }) => label) ?? null,
    take(label) {
      const choice = answer.options.find((option) => option.label === label)
      if (typeof choice.apply === 'function') choice.apply(view, choice, answer.from, head)
      else view.dispatch({ changes: { from: answer.from, to: head, insert: label }, selection: { anchor: answer.from + label.length } })
      return editor.shown
    },
  }
}

test('linked numbers come first, with brackets that keep the space after them', () => {
  const { names, take } = suggest('The mean is \\me|')
  assert.deepEqual(names.slice(0, 3), ['\\meanA', '\\meanB', '\\section'])
  assert.equal(take('\\meanA'), 'The mean is \\meanA{}|')
})

test('a command gets its brackets only once', () => {
  assert.equal(suggest('\\text|').take('\\textbf'), '\\textbf{|}')
  assert.equal(suggest('\\sec|{Results}').take('\\section'), '\\section{|Results}')
  assert.equal(suggest('\\fr|').take('\\frac'), '\\frac{|}{}')
})

test('names of sources, labels and graphs', () => {
  assert.deepEqual(suggest('\\cite{|}').names, ['Sun2012', 'Gong2010'])
  assert.equal(suggest('\\citep[p. 3]{Sun2012, Go|}').take('Gong2010'), '\\citep[p. 3]{Sun2012, Gong2010|}')
  assert.equal(suggest('\\cite{Go|').take('Gong2010'), '\\cite{Gong2010}|')
  assert.deepEqual(suggest('\\ref{fig|}').names, ['fig:strength', 'tab:new'])
  assert.deepEqual(suggest('\\includegraphics[width=3cm]{|}').names, ['generated/figures/strength.pdf'])
})

test('an environment is closed at once', () => {
  assert.equal(suggest('  \\begin{item|').take('itemize'), '  \\begin{itemize}\n    \\item |\n  \\end{itemize}')
  assert.equal(suggest('\\begin{eq|}').take('equation'), '\\begin{equation}\n  |\n\\end{equation}')
  assert.equal(suggest('\\begin{tab|}{lr}').take('tabular'), '\\begin{tabular}|{lr}')
})

test('no suggestions where they would disturb', () => {
  for (const text of ['Plain words|', 'End of line \\\\|', '% a comment \\me|', '\\textbf{wo|}', '\\cite{Sun2012} a|']) assert.equal(suggest(text).names, null, text)
  assert.equal(suggest('\\me|', { ...FULL, isLatex: false }).names, null)
})
