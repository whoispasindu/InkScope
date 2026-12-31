import { Fold, MenuButton, Select, Switch, TextField } from '../shared/controls.tsx'
import type { ImportChoices, Kind, Preview, Role } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { whole } from '../shared/text.ts'

const KINDS: readonly (readonly [Kind, string])[] = [
  ['number', 'Numbers'],
  ['text', 'Text'],
  ['date', 'Dates'],
]

const DATE_ORDERS: readonly (readonly ['ymd' | 'dmy' | 'mdy', string])[] = [
  ['ymd', 'Year, month, day'],
  ['dmy', 'Day, month, year'],
  ['mdy', 'Month, day, year'],
]

const ROLES: readonly (readonly [Role, string])[] = [
  ['X', 'X'],
  ['Y', 'Y'],
  ['Y error', 'Y error'],
  ['Label', 'Label'],
]

interface ColumnSettingsProps {
  unitId: string
  preview: Preview
  selectedCol: number
  onSelectColumn: (index: number) => void
  onUpdateColumn: (index: number, patch: Partial<NonNullable<ImportChoices['columns']>[string]>) => void
}

/** Column tab of the right-hand Import Settings panel. */
export function ColumnSettings({ unitId, preview, selectedCol, onSelectColumn, onUpdateColumn }: ColumnSettingsProps) {
  if (preview.columns.length === 0) return null
  const col = preview.columns[Math.min(selectedCol, preview.columns.length - 1)]
  const label = `${col.letter} · ${col.name || 'Empty'}`

  const menuItems = preview.columns.map((item) => ({
    text: `${item.letter} · ${item.name || 'Empty'}`,
    chosen: item.index === col.index,
    run: () => onSelectColumn(item.index),
  }))

  const validCount = Math.max(0, preview.rows - col.missing - col.rejected)
  const counts: [string, string][] = []
  if (col.use) {
    counts.push([
      col.kind === 'number' ? 'Numbers' : col.kind === 'date' ? 'Dates' : 'Text cells',
      whole(validCount),
    ])
    if (col.kind !== 'text') {
      counts.push([col.kind === 'date' ? 'Not a date' : 'Not a number', whole(col.rejected)])
    }
    counts.push(['Missing', whole(col.missing)])
    if (!preview.whole_file) {
      counts.push(['Counted in', `first ${whole(preview.rows)} rows`])
    }
  }

  return (
    <>
      <Fold title="Column">
        <div className="rows" key={`${unitId}\0${col.index}`}>
          <div className="import-col-pick">
            <MenuButton className="box import-col-btn" label="Choose column" title={label} items={menuItems}>
              <span className="cut">{label}</span>
              <Icon name="updown" size={16} />
            </MenuButton>
          </div>
          <div className="row">
            <span>Import it</span>
            <Switch on={col.use} label="Import this column" onChange={(use) => onUpdateColumn(col.index, { use })} />
          </div>
          <label className="row">
            Long Name
            <TextField value={col.name} label="Long Name" onDone={(name) => onUpdateColumn(col.index, { name })} />
          </label>
          <label className="row">
            Units
            <TextField value={col.unit} label="Units" onDone={(unit) => onUpdateColumn(col.index, { unit })} />
          </label>
          <label className="row">
            Holds
            <Select
              value={col.kind}
              options={KINDS}
              label="Holds"
              onChange={(kind) => onUpdateColumn(col.index, { kind, role: undefined })}
            />
          </label>
          {col.kind === 'date' && (
            <label className="row">
              Date order
              <Select
                value={col.date_order}
                options={DATE_ORDERS}
                label="Order of day, month and year"
                onChange={(date_order) => onUpdateColumn(col.index, { date_order })}
              />
            </label>
          )}
          <label className="row">
            Plot as
            <Select
              value={col.role}
              options={ROLES}
              label="Plot as"
              onChange={(role) => onUpdateColumn(col.index, { role })}
            />
          </label>
        </div>
      </Fold>

      <Fold title="In this column">
        {col.use ? (
          <div className="rows import-counts">
            {counts.map(([key, value]) => (
              <div className="row" key={key}>
                <span>{key}</span>
                <span className="value">{value}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="hint">This column will not be imported.</p>
        )}
      </Fold>
    </>
  )
}
