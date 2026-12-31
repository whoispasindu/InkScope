import { useState, type FormEvent } from 'react'
import { askEngine } from '../shared/engine.ts'
import { useApp } from '../shared/app.ts'
import type { SheetState } from '../shared/sheet/useSheetState.ts'

export function FormulaForm({ sheet, onDone }: { sheet: SheetState; onDone: () => void }) {
  const { setProject } = useApp()
  const { table, column, openTable } = sheet
  const [name, setName] = useState('New column')
  const [formula, setFormula] = useState(column.kind === 'number' ? `${column.letter} * 2` : '')
  const [problem, setProblem] = useState('')
  const add = async (event: FormEvent) => {
    event.preventDefault()
    try {
      if (!formula.trim()) return setProblem('Type a formula, such as A * 2.')
      const answer = await askEngine('add_column', { table: table.id, name, kind: 'number', formula })
      setProject(answer.project)
      openTable(table.id, table.columns.length)
      onDone()
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    }
  }
  return (
    <form onSubmit={(event) => void add(event)}>
      <label>
        Column name
        <input value={name} maxLength={200} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        Formula
        <input
          autoFocus
          className="sheet-code"
          value={formula}
          maxLength={1000}
          spellCheck={false}
          onChange={(event) => {
            setFormula(event.target.value)
            setProblem('')
          }}
        />
      </label>
      <span className="sheet-quiet">Use column letters, + - * / ^ and brackets. Functions: sqrt, ln, log, exp, abs.</span>
      {problem && <span role="alert" className="sheet-problem">{problem}</span>}
      <button type="submit" className="main">Add column</button>
    </form>
  )
}
