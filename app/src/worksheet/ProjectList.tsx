import { useState } from 'react'
import { Icon } from '../shared/Icon.tsx'
import { many } from '../shared/text.ts'
import { columnLabel, MAX_LISTED_COLUMNS, moreColumnsText } from './columns.ts'
import './panels.css'
import { useSheet } from './sheet.ts'

/** The left sidebar listing the sheets of the project and the columns of the open sheet. */
export function ProjectList({ onHide, onImport, onPick }: { onHide: () => void; onImport: () => void; onPick: () => void }) {
  const { project, table, column, openTable, pickColumn } = useSheet()
  const [sheetsOpen, setSheetsOpen] = useState(true)
  const [colsOpen, setColsOpen] = useState(true)

  const listedColumns = table.columns.slice(0, MAX_LISTED_COLUMNS)
  const extraColumns = table.columns.length - listedColumns.length

  return (
    <nav className="sidebar" aria-label="Project">
      <div className="sidebar-head">
        <h2>Project Explorer</h2>
        <button type="button" className="tool" title="Import data" aria-label="Import data into this project" onClick={onImport}>
          <Icon name="plus" />
        </button>
        <button type="button" className="tool" title="Hide project list" aria-label="Hide project list" onClick={onHide}>
          <Icon name="leftPanel" />
        </button>
      </div>

      <div className="sheet-tree">
        <button type="button" className="leaf sheet-folder" aria-expanded={sheetsOpen} onClick={() => setSheetsOpen((open) => !open)}>
          <Icon name={sheetsOpen ? 'down' : 'next'} size={14} />
          <Icon name="sheets" color="var(--icon-table)" />
          <span>Sheets</span>
        </button>
        {sheetsOpen &&
          project.tables.map((item) => {
            const label = `${item.name} · ${many(item.rows, 'row')}`
            return (
              <button
                key={item.id}
                type="button"
                className="leaf sheet-leaf"
                aria-current={item.id === table.id ? 'true' : undefined}
                onClick={() => {
                  openTable(item.id)
                  onPick()
                }}
              >
                <Icon name="table" size={17} color="var(--icon-table)" />
                <span className="cut" title={label}>
                  {label}
                </span>
              </button>
            )
          })}
      </div>

      <div className="sheet-cols">
        <button type="button" className="leaf sheet-cols-head" aria-expanded={colsOpen} onClick={() => setColsOpen((open) => !open)}>
          <span>Columns</span>
          <Icon name={colsOpen ? 'up' : 'down'} size={15} />
        </button>
        {colsOpen && (
          <>
            {listedColumns.map((item, index) => {
              const label = columnLabel(item)
              return (
                <button
                  key={item.id}
                  type="button"
                  className="leaf sheet-col-leaf"
                  aria-current={item.id === column.id ? 'true' : undefined}
                  onClick={() => {
                    pickColumn(index)
                    onPick()
                  }}
                >
                  <Icon name="column" size={17} color="var(--icon-table)" />
                  <span className="cut" title={label}>
                    {label}
                  </span>
                </button>
              )
            })}
            {extraColumns > 0 && <p className="sheet-more">{moreColumnsText(extraColumns)}</p>}
          </>
        )}
      </div>
    </nav>
  )
}
