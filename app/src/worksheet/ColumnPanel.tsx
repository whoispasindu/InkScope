import { useApp } from '../shared/app.ts'
import { Fold, MenuButton, Select, TextField, type MenuItem } from '../shared/controls.tsx'
import type { Role } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { many } from '../shared/text.ts'
import { ColumnStatistics } from './ColumnStatistics.tsx'
import { columnLabel, MAX_LISTED_COLUMNS, moreColumnsText } from '../shared/sheet/columns.ts'
import './panels.css'
import { QuickLook } from './QuickLook.tsx'
import { useSheet } from '../shared/sheet/sheet.ts'

const ROLES: readonly (readonly [Role, string])[] = [
  ['X', 'X'],
  ['Y', 'Y'],
  ['Y error', 'Y error'],
  ['Label', 'Label'],
]

const DECIMALS: readonly (readonly [string, string])[] = [
  ['-1', 'Automatic'],
  ['0', '0'],
  ['1', '1'],
  ['2', '2'],
  ['3', '3'],
  ['4', '4'],
  ['5', '5'],
  ['6', '6'],
  ['7', '7'],
  ['8', '8'],
  ['9', '9'],
  ['10', '10'],
]

/** The right panel showing properties, quick look, statistics and source of the selected column. */
export function ColumnPanel() {
  const { makeGraph } = useApp()
  const { project, table, column, pickColumn, change } = useSheet()

  const currentLabel = columnLabel(column)
  const listedColumns = table.columns.slice(0, MAX_LISTED_COLUMNS)
  const extraColumns = table.columns.length - listedColumns.length

  const pickerItems: MenuItem[] = listedColumns.map((item, index) => ({
    text: columnLabel(item),
    chosen: item.id === column.id,
    run: () => pickColumn(index),
  }))
  if (extraColumns > 0) {
    pickerItems.push({ text: moreColumnsText(extraColumns), off: true, run: () => {} })
  }

  const source = project.sources.find((item) => item.id === table.source)
  const fileText = column.formula ? 'Calculated here' : column.added ? 'Typed here' : (source?.name ?? '–')
  const keptText = !column.formula && !column.added && source ? (source.keep === 'copy' ? 'Copy in the project' : 'Link to the file') : null
  const columnText = `${table.name}, column ${column.letter}`

  return (
    <aside className="panel" aria-label="Column properties">
      <h2>Column Properties</h2>
      <div className="sheet-col-pick">
        <MenuButton className="box sheet-col-btn" label="Choose column" title={currentLabel} items={pickerItems}>
          <Icon name="column" color="var(--icon-table)" />
          <span className="cut">{currentLabel}</span>
          <Icon name="updown" size={16} />
        </MenuButton>
      </div>

      <div className="sheet-panel-scroll">
        <Fold title="Properties">
          <div className="rows" key={`${table.id}\0${column.id}`}>
            <label className="row">
              Long Name
              <TextField value={column.name} label="Long Name" onDone={(name) => void change('change_column', { column: column.id, changes: { name } })} />
            </label>
            <label className="row">
              Units
              <TextField value={column.unit} label="Units" onDone={(unit) => void change('change_column', { column: column.id, changes: { unit } })} />
            </label>
            <label className="row">
              Comments
              <TextField
                value={column.comment}
                label="Comments"
                onDone={(comment) => void change('change_column', { column: column.id, changes: { comment } })}
              />
            </label>
            <label className="row">
              Plot as
              <Select
                value={column.role}
                options={ROLES}
                label="Plot as"
                onChange={(role) => void change('change_column', { column: column.id, changes: { role } })}
              />
            </label>
            {column.kind === 'number' && (
              <label className="row">
                Decimals
                <Select
                  value={String(column.decimals)}
                  options={DECIMALS}
                  label="Decimals"
                  onChange={(value) => void change('change_column', { column: column.id, changes: { decimals: Number(value) } })}
                />
              </label>
            )}
            {column.formula && (
              <label className="row sheet-formula-row">
                Formula
                <TextField
                  value={column.formula}
                  label="Formula"
                  mono
                  onDone={(formula) => void change('change_column', { column: column.id, changes: { formula } })}
                />
              </label>
            )}
            {column.added && (
              <button type="button" className="box sheet-remove-col" onClick={() => void change('remove_column', { column: column.id })}>
                Remove this column
              </button>
            )}
          </div>
        </Fold>

        <Fold title="Quick look">
          <QuickLook />
        </Fold>

        <Fold title="Quick statistics">
          <ColumnStatistics />
        </Fold>

        <Fold title="Source">
          <div className="rows">
            <div className="row">
              <span>File</span>
              <span className="value" title={fileText}>
                {fileText}
              </span>
            </div>
            {keptText && (
              <div className="row">
                <span>Kept as</span>
                <span className="value">{keptText}</span>
              </div>
            )}
            <div className="row">
              <span>Column</span>
              <span className="value" title={columnText}>
                {columnText}
              </span>
            </div>
          </div>
          {table.rejected > 0 && (
            <p className="warning">
              {many(table.rejected, 'cell')} of the file could not be read. {table.rejected === 1 ? 'It is' : 'They are'} empty here.
            </p>
          )}
        </Fold>
      </div>
      {column.kind === 'number' && (
        <div className="sheet-make-graph">
          <button type="button" onClick={() => makeGraph({ table: table.id, ys: column.role === 'Y' ? [column.id] : [] })}>
            <Icon name="graph" />
            Make a graph from this column
          </button>
        </div>
      )}
    </aside>
  )
}
