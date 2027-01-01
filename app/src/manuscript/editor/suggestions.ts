import { autocompletion, pickedCompletion, startCompletion, type Completion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete'
import type { Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { deliberate, factsField, latexField, paperActions, type Citable, type PaperFacts } from './paperFacts.ts'

/** A suggestion. A linked number shows its value on the right. */
interface Suggestion extends Completion {
  value?: string
}

/** What authors write most often. `|` is where the cursor goes. */
const COMMANDS: readonly (readonly [string, string])[] = [
  ['section{|}', 'Section'], ['subsection{|}', 'Subsection'], ['subsubsection{|}', 'Sub-subsection'],
  ['textbf{|}', 'Bold'], ['emph{|}', 'Italic'], ['cite{|}', 'Cite a source'], ['ref{|}', 'Refer to a label'], ['label{|}', 'Name this place'],
  ['begin{|}', 'Start a list, figure, …'], ['end{|}', ''], ['item ', 'Next point of a list'], ['caption{|}', 'Text below a figure'],
  ['includegraphics{|}', 'Picture'], ['input{|}', 'Text from another file'], ['usepackage{|}', 'Package'], ['footnote{|}', 'Footnote'],
  ['textsubscript{|}', 'Lower letters'], ['textsuperscript{|}', 'Raised letters'], ['url{|}', 'Web address'], ['href{|}{}', 'Link with words'],
  ['frac{|}{}', 'Fraction'], ['sqrt{|}', 'Root'], ['centering', 'In the middle'], ['clearpage', 'New page'],
]
const ENVIRONMENTS = ['itemize', 'enumerate', 'equation', 'align', 'figure', 'table', 'tabular', 'abstract', 'center', 'quote', 'figure*', 'table*', 'equation*', 'align*', 'verbatim']
const LISTS = new Set(['itemize', 'enumerate'])

/** Puts a suggestion in the place of the typed letters. */
function put(code: string, thenSuggest = false): Completion['apply'] {
  return (view: EditorView, completion: Completion, from: number, to: number) => {
    const hole = code.indexOf('|')
    const hasBrackets = hole > 0 && code[hole - 1] === '{' && view.state.sliceDoc(to, to + 1) === '{'
    const before = hole < 0 ? code : code.slice(0, hasBrackets ? hole - 1 : hole)
    const insert = before + (hole < 0 || hasBrackets ? '' : code.slice(hole + 1))
    view.dispatch({
      changes: { from, to, insert }, selection: { anchor: from + before.length + (hasBrackets ? 1 : 0) },
      annotations: [pickedCompletion.of(completion), deliberate.of(true)], userEvent: 'input.complete', scrollIntoView: true,
    })
    if (thenSuggest) startCompletion(view)
  }
}

function commandsIn({ numbers }: PaperFacts): Suggestion[] {
  return [
    ...Object.entries(numbers).map(([name, { value, what }]): Suggestion => ({ label: `\\${name}`, detail: what, value, type: 'number', boost: 50, apply: put(`\\${name}{}`) })),
    ...COMMANDS.map(([code, detail]): Suggestion => {
      const name = /^[a-z]+/.exec(code)![0]
      return { label: `\\${name}`, detail, type: 'command', apply: put(`\\${code}`, ['cite', 'ref', 'begin', 'includegraphics'].includes(name)) }
    }),
  ]
}

/** Closes the environment at the same time. */
function beginOf(name: string): Suggestion {
  const apply: Completion['apply'] = (view, completion, from, to) => {
    const { state } = view
    const line = state.doc.lineAt(from)
    const indent = /^[ \t]*/.exec(line.text)![0]
    const isClosed = state.sliceDoc(to, to + 1) === '}'
    const isAlone = !state.sliceDoc(to + (isClosed ? 1 : 0), line.to).trim()
    if (!isAlone) return view.dispatch({ changes: { from, to, insert: name }, selection: { anchor: from + name.length + (isClosed ? 1 : 0) }, annotations: [pickedCompletion.of(completion), deliberate.of(true)], userEvent: 'input.complete' })
    const before = `${name}}\n${indent}  ${LISTS.has(name) ? '\\item ' : ''}`
    view.dispatch({
      changes: { from, to: line.to, insert: `${before}\n${indent}\\end{${name}}` }, selection: { anchor: from + before.length },
      annotations: [pickedCompletion.of(completion), deliberate.of(true)], userEvent: 'input.complete', scrollIntoView: true,
    })
  }
  return { label: name, type: 'environment', apply }
}

/** Closes the bracket too, and adds the entry if the .bib file does not have it yet. */
function sourceOf({ key, title, item }: Citable): Suggestion {
  const apply: Completion['apply'] = (view, completion, from, to) => {
    const end = /^\s*[,}]/.test(view.state.sliceDoc(to, to + 20)) ? '' : '}'
    view.dispatch({ changes: { from, to, insert: key + end }, selection: { anchor: from + key.length + end.length }, annotations: pickedCompletion.of(completion), userEvent: 'input.complete' })
    if (item) view.state.facet(paperActions).addEntry(item)
  }
  return { label: key, detail: title, type: 'source', apply }
}

const IN_BRACKETS = /\\([A-Za-z]+)\*?(?:\[[^\]\n]*\])*\{([^{}\n]*)$/

/** What can stand in the brackets of this command */
function namesFor(command: string, { citable, labels, graphs }: PaperFacts): Suggestion[] | null {
  if (/^[a-z]*cite[a-z]*$/i.test(command)) return citable.map(sourceOf)
  if (/^(?:eq|auto|page|c|C)?ref$/.test(command)) return labels.map((label) => ({ label, type: 'label' }))
  if (command === 'includegraphics') return Object.keys(graphs).map((label) => ({ label, type: 'graph' }))
  return command === 'begin' ? ENVIRONMENTS.map(beginOf) : null
}

/** Suggestions for the LaTeX before the cursor */
export function suggestionsAt(context: CompletionContext): CompletionResult | null {
  const { state, pos } = context
  const facts = state.field(factsField)
  const token = state.field(latexField).tokenAround(pos) ?? state.field(latexField).tokenAround(pos - 1)
  if (!facts.isLatex || state.readOnly || token?.kind === 'comment' || token?.kind === 'code') return null
  const line = state.doc.lineAt(pos)
  const before = state.sliceDoc(Math.max(line.from, pos - 300), pos)
  const typed = /(?:^|[^\\])(?:\\\\)*(\\[A-Za-z]*)$/.exec(before)?.[1]
  if (typed) return { from: pos - typed.length, options: commandsIn(facts), validFor: /^\\[A-Za-z]*$/ }
  const inside = IN_BRACKETS.exec(before)
  const options = inside && namesFor(inside[1], facts)
  if (!options?.length) return null
  const start = /[^,]*$/.exec(inside![2])![0].trimStart() // \cite can have several names.
  return { from: pos - start.length, options, validFor: /^[^{},\s]*$/ }
}

export const suggestions: Extension = autocompletion({
  override: [suggestionsAt], icons: false, maxRenderedOptions: 60,
  optionClass: ({ type }) => `suggest-${type}`,
  addToOptions: [{ render: (suggestion: Suggestion) => (suggestion.value ? Object.assign(document.createElement('span'), { className: 'suggest-value', textContent: suggestion.value }) : null), position: 90 }],
})
