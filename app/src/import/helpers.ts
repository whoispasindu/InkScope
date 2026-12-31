import type { ImportChoices } from '../shared/engine.ts'

export const LARGE_FILE_BYTES = 1_000_000_000

/** File name without its last extension, matching Python's Path.stem. */
export function fileStem(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

/** Stable identifier for a unit: a text file uses its file ID, an Excel sheet pairs file ID and sheet name. */
export function unitIdOf(fileId: string, sheet?: string): string {
  return sheet === undefined ? fileId : `${fileId}\0${sheet}`
}

/** Strips undefined fields so only the user's own choices travel to the engine. */
export function cleanChoices(choices: ImportChoices): ImportChoices {
  const out: ImportChoices = {}
  if (choices.encoding !== undefined) out.encoding = choices.encoding
  if (choices.separator !== undefined) out.separator = choices.separator
  if (choices.decimal !== undefined) out.decimal = choices.decimal
  if (choices.names_row !== undefined) out.names_row = choices.names_row
  if (choices.units !== undefined) out.units = choices.units
  if (choices.first_row !== undefined) out.first_row = choices.first_row
  if (choices.missing !== undefined) out.missing = choices.missing
  if (choices.sheet !== undefined) out.sheet = choices.sheet
  if (choices.range !== undefined && choices.range !== '') out.range = choices.range
  if (choices.table_name !== undefined) out.table_name = choices.table_name
  if (choices.columns) {
    const columns: NonNullable<ImportChoices['columns']> = {}
    for (const [key, value] of Object.entries(choices.columns)) {
      const cleaned: NonNullable<ImportChoices['columns']>[string] = {}
      if (value.name !== undefined) cleaned.name = value.name
      if (value.unit !== undefined) cleaned.unit = value.unit
      if (value.kind !== undefined) cleaned.kind = value.kind
      if (value.role !== undefined) cleaned.role = value.role
      if (value.use !== undefined) cleaned.use = value.use
      if (value.date_order !== undefined) cleaned.date_order = value.date_order
      if (Object.keys(cleaned).length > 0) columns[key] = cleaned
    }
    if (Object.keys(columns).length > 0) out.columns = columns
  }
  return out
}
