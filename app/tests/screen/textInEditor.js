import { history } from '@codemirror/commands'
import { EditorState, Transaction } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import { factsField, latexField, setFacts } from '../../src/manuscript/editor/paperFacts.ts'
import { visualField } from '../../src/manuscript/editor/visual/visualField.ts'
import { visualKeys } from '../../src/manuscript/editor/visual/visualKeys.ts'
import { pastedText, visualRules } from '../../src/manuscript/editor/visual/visualRules.ts'

export const FACTS = { numbers: { meanA: { value: '13.0', what: 'Mean of batch A' }, meanB: { value: '17.5', what: 'Mean of batch B' } }, graphs: {}, labels: ['tab:new'], citable: [], cited: [], isLatex: true }

/** An editor without a window. “|” is the cursor, and two of them choose the text between them. */
export function open(text, kind = 'visual') {
  const [before, chosen, after] = text.split('|')
  const view = {
    state: EditorState.create({ doc: text.replaceAll('|', ''), extensions: [history(), factsField, latexField, kind === 'visual' ? [visualField, visualRules, visualKeys] : []] }),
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
    run(...commands) {
      for (const command of commands) command(view)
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
