import { Fold, Segments, Select, TextField } from '../shared/controls.tsx'
import type { ChosenFile, ImportChoices, Preview } from '../shared/engine.ts'
import { fileSize, whole } from '../shared/text.ts'
import { LARGE_FILE_BYTES } from './helpers.ts'
import type { FieldErrorKey, KeepMode } from './useImports.ts'

const SEPARATORS = [
  ['comma', 'Comma'],
  ['semicolon', 'Semicolon'],
  ['tab', 'Tab'],
  ['space', 'Space'],
] as const

const DECIMALS = [
  ['point', 'Point, 1.5'],
  ['comma', 'Comma, 1,5'],
] as const

const ENCODINGS = [
  ['UTF-8', 'UTF-8'],
  ['UTF-16', 'UTF-16'],
  ['Windows-1252', 'Windows-1252'],
  ['Windows-1250', 'Windows-1250'],
  ['Windows-1251', 'Windows-1251'],
  ['Mac Roman', 'Mac Roman'],
  ['Shift JIS', 'Shift JIS'],
  ['GB 18030', 'GB 18030'],
] as const

const UNIT_OPTIONS = [
  ['brackets', 'In brackets'],
  ['next', 'Row after names'],
  ['none', 'No units'],
] as const

const KEEP_OPTIONS = [
  ['copy', 'Copy'],
  ['link', 'Link'],
] as const

interface FileSettingsProps {
  file: ChosenFile
  sheetName?: string
  preview: Preview
  keep: KeepMode
  fieldErrors: Partial<Record<FieldErrorKey, string>>
  onUpdateChoices: (updater: (current: ImportChoices) => ImportChoices, field?: FieldErrorKey) => void
  onFieldError: (field: FieldErrorKey, message: string) => void
  onResetColumn: () => void
  onKeepChange: (keep: 'copy' | 'link') => void
  onReset: () => void
}

/** File tab of the right-hand Import Settings panel. */
export function FileSettings({
  file,
  sheetName,
  preview,
  keep,
  fieldErrors,
  onUpdateChoices,
  onFieldError,
  onResetColumn,
  onKeepChange,
  onReset,
}: FileSettingsProps) {
  const { settings } = preview
  const isExcel = sheetName !== undefined

  const namesOptions: [string, string][] = [['none', 'No names']]
  for (let row = 1; row <= 10; row++) namesOptions.push([String(row), `Row ${row}`])
  if (settings.names_row !== null && settings.names_row > 10) {
    namesOptions.push([String(settings.names_row), `Row ${whole(settings.names_row)}`])
  }

  const keepText =
    keep === 'copy'
      ? file.size > LARGE_FILE_BYTES
        ? `Copying needs ${fileSize(file.size)} of free space.`
        : 'The original is kept, unchanged, inside the project.'
      : keep === 'link'
        ? 'The file stays where it is. InkScope tells you if it changes or disappears.'
        : 'Choose one before you import.'

  const handleRangeDone = (raw: string) => {
    const trimmed = raw.trim()
    if (trimmed.length > 40) {
      onFieldError('range', 'Write the range like B3:F50.')
      return
    }
    onUpdateChoices((current) => ({ ...current, range: trimmed || undefined, columns: undefined }), 'range')
    onResetColumn()
  }

  const handleNamesChange = (value: string) => {
    const namesRow = value === 'none' ? null : Number(value)
    const firstRow = namesRow === null ? 1 : namesRow + (settings.units === 'next' ? 2 : 1)
    onUpdateChoices((current) => ({ ...current, names_row: namesRow, first_row: firstRow, columns: undefined }))
    onResetColumn()
  }

  const handleUnitsChange = (value: 'brackets' | 'next' | 'none') => {
    const namesRow = settings.names_row
    const curUnits = settings.units
    const curFirst = settings.first_row
    onUpdateChoices((current) => {
      const next: ImportChoices = { ...current, units: value }
      if (value === 'next' && namesRow !== null && curFirst === namesRow + 1) {
        next.first_row = namesRow + 2
      } else if (value !== 'next' && curUnits === 'next' && namesRow !== null && curFirst === namesRow + 2) {
        next.first_row = namesRow + 1
      }
      return next
    })
  }

  const handleFirstRowDone = (raw: string) => {
    const trimmed = raw.trim()
    if (!/^\d+$/.test(trimmed)) {
      onFieldError('first_row', 'Type a whole row number from 1 to 1,000.')
      return
    }
    const num = Number(trimmed)
    if (num < 1 || num > 100_000) {
      onFieldError('first_row', 'The first data row must be between 1 and 1,000.')
      return
    }
    onUpdateChoices((current) => ({ ...current, first_row: num }), 'first_row')
  }

  const handleMissingDone = (raw: string) => {
    const list = raw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 100)
    onUpdateChoices((current) => ({ ...current, missing: list }))
  }

  return (
    <>
      {!isExcel ? (
        <Fold title="How the file is written">
          <div className="rows">
            <label className="row">
              Separator
              <Select
                value={settings.separator ?? 'comma'}
                options={SEPARATORS}
                label="Separator"
                onChange={(separator) => {
                  onUpdateChoices((current) => ({ ...current, separator, columns: undefined }))
                  onResetColumn()
                }}
              />
            </label>
            <label className="row">
              Decimals
              <Select
                value={settings.decimal ?? 'point'}
                options={DECIMALS}
                label="Decimals"
                onChange={(decimal) => onUpdateChoices((current) => ({ ...current, decimal }))}
              />
            </label>
            <label className="row">
              Encoding
              <Select
                value={settings.encoding ?? 'UTF-8'}
                options={ENCODINGS}
                label="Encoding"
                onChange={(encoding) => onUpdateChoices((current) => ({ ...current, encoding }))}
              />
            </label>
          </div>
        </Fold>
      ) : (
        <Fold title="Sheet">
          <p className="hint import-sheet-name cut" title={sheetName}>
            {sheetName}
          </p>
          <div className="rows">
            <label className="row">
              Cells
              <TextField value={settings.range ?? ''} label="Cells" onDone={handleRangeDone} />
            </label>
          </div>
          {fieldErrors.range && (
            <p role="alert" className="warning">
              {fieldErrors.range}
            </p>
          )}
          <p className="hint">Macros in Excel files never run.</p>
        </Fold>
      )}

      <Fold title="Rows">
        <div className="rows">
          <label className="row">
            Names
            <Select
              value={settings.names_row === null ? 'none' : String(settings.names_row)}
              options={namesOptions}
              label="Names"
              onChange={handleNamesChange}
            />
          </label>
          <label className="row">
            Units
            <Select value={settings.units} options={UNIT_OPTIONS} label="Units" onChange={handleUnitsChange} />
          </label>
          <label className="row">
            Data starts
            <TextField
              value={String(settings.first_row)}
              label="Row where the data starts"
              numeric
              onDone={handleFirstRowDone}
            />
          </label>
        </div>
        {fieldErrors.first_row && (
          <p role="alert" className="warning">
            {fieldErrors.first_row}
          </p>
        )}
      </Fold>

      <Fold title="Missing values">
        <label className="row">
          Written as
          <TextField value={settings.missing.join(', ')} label="Missing values" onDone={handleMissingDone} />
        </label>
        <p className="hint">Separate them with commas. Empty cells always count as missing, never as zero.</p>
      </Fold>

      <Fold title="Original file">
        <Segments value={keep} options={KEEP_OPTIONS} label="Original file" onChange={onKeepChange} />
        <p className="hint">{keepText}</p>
      </Fold>

      <div className="import-redo">
        <button className="box" onClick={onReset}>
          Detect settings again
        </button>
      </div>
    </>
  )
}
