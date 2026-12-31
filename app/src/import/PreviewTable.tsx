import { useMemo, type KeyboardEvent, type MouseEvent } from 'react'
import { columnTag, formatCell } from '../shared/cells.ts'
import type { Preview, Role } from '../shared/engine.ts'
import { many, whole } from '../shared/text.ts'

const MAX_SHOWN_COLUMNS = 60

interface PreviewTableProps {
  preview: Preview
  isExcel: boolean
  selectedCol: number
  onSelectColumn: (index: number) => void
}

function roleClass(role: Role): string {
  if (role === 'X') return 'import-role-x'
  if (role === 'Y') return 'import-role-y'
  if (role === 'Y error') return 'import-role-err'
  return 'import-role-label'
}

/** Shows the engine's table preview (`preview.shown`) with column roles, colors and refused cells. */
export function PreviewTable({ preview, isExcel, selectedCol, onSelectColumn }: PreviewTableProps) {
  const shownColumns = useMemo(() => preview.columns.slice(0, MAX_SHOWN_COLUMNS), [preview.columns])

  const wrongMap = useMemo(() => {
    const map = new Map<string, { text: string; reason: string }>()
    for (const item of preview.shown.wrong) {
      map.set(`${item.row_id}\0${item.column}`, { text: item.text, reason: item.reason })
    }
    return map
  }, [preview.shown.wrong])

  const colWidth = isExcel ? 128 : 134
  const tableWidth = 88 + shownColumns.length * colWidth
  const rowCount = preview.shown.file_row.length

  const pickFromClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-c]')
    if (target?.dataset.c !== undefined) onSelectColumn(Number(target.dataset.c))
  }

  const pickFromKey = (index: number) => (event: KeyboardEvent<HTMLTableCellElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelectColumn(index)
    }
  }

  const notes: string[] = []
  if (preview.columns.length > MAX_SHOWN_COLUMNS) {
    notes.push(`Showing the first ${MAX_SHOWN_COLUMNS} of ${whole(preview.columns.length)} columns. All of them are imported.`)
  }
  if (preview.whole_file && preview.rows > rowCount) {
    notes.push(`Showing the first ${whole(rowCount)} of ${many(preview.rows, 'row')}.`)
  } else if (!preview.whole_file && preview.rows > rowCount) {
    notes.push(`Showing the first ${whole(rowCount)} rows.`)
  }

  return (
    <div className="import-grid" tabIndex={0} role="region" aria-label="Preview of the table" onClick={pickFromClick}>
      <table style={{ width: tableWidth }}>
        <thead>
          <tr>
            <th className="import-rh import-corner" aria-label="Row" />
            {shownColumns.map((col) => {
              const selected = col.index === selectedCol
              const tag = col.use ? columnTag(col) : col.letter
              const cls = ['import-col-head', col.use ? roleClass(col.role) : '', selected ? 'import-selected' : '']
                .filter(Boolean)
                .join(' ')
              return (
                <th
                  key={col.id}
                  data-c={col.index}
                  className={cls}
                  tabIndex={0}
                  aria-selected={selected}
                  onKeyDown={pickFromKey(col.index)}
                >
                  {tag}
                </th>
              )
            })}
          </tr>
          <tr className="import-label-row import-label-name">
            <th className="import-rh">Long Name</th>
            {shownColumns.map((col) => {
              const label = col.use ? col.name : col.looks_empty ? 'Empty' : 'Not imported'
              return (
                <th key={col.id} data-c={col.index} title={label} className={col.use ? undefined : 'import-dim'}>
                  {label}
                </th>
              )
            })}
          </tr>
          <tr className="import-label-row">
            <th className="import-rh">Units</th>
            {shownColumns.map((col) => (
              <th key={col.id} data-c={col.index} title={col.unit || undefined} className={col.use ? undefined : 'import-dim'}>
                {col.unit}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {preview.shown.file_row.map((fileRow, rowIndex) => (
            <tr key={rowIndex}>
              <td className="import-rh" title={`Row ${whole(fileRow)} in the file`}>
                {rowIndex + 1}
              </td>
              {shownColumns.map((col) => {
                const selected = col.index === selectedCol
                if (!col.use) {
                  return (
                    <td key={col.id} data-c={col.index} className="import-unused import-align-center">
                      –
                    </td>
                  )
                }
                const value = preview.shown.cells[col.id]?.[rowIndex] ?? null
                if (value === null) {
                  const wrong = wrongMap.get(`${rowIndex + 1}\0${col.id}`)
                  if (wrong) {
                    const align = col.kind === 'text' ? 'import-align-left' : 'import-align-right'
                    return (
                      <td key={col.id} data-c={col.index} className={`import-wrong ${align}`} title={wrong.reason}>
                        {wrong.text}
                      </td>
                    )
                  }
                  return (
                    <td
                      key={col.id}
                      data-c={col.index}
                      className={selected ? 'import-missing import-align-center import-selected' : 'import-missing import-align-center'}
                      title="Missing"
                    >
                      –
                    </td>
                  )
                }
                const text = formatCell(value, { kind: col.kind, decimals: -1 })
                const align = col.kind === 'text' ? 'import-align-left' : 'import-align-right'
                return (
                  <td
                    key={col.id}
                    data-c={col.index}
                    className={selected ? `${align} import-selected` : align}
                    title={typeof value === 'string' && value.length > 14 ? value : undefined}
                  >
                    {text}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {notes.length > 0 && <p className="import-grid-more">{notes.join(' ')}</p>}
    </div>
  )
}
