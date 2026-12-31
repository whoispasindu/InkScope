import { askEngine, type ChosenFile, type ImportChoices, type ImportProgress, type Project, type Table } from '../shared/engine.ts'
import { many, whole } from '../shared/text.ts'
import { cleanChoices, fileStem, LARGE_FILE_BYTES, unitIdOf } from './helpers.ts'
import type { DoneTableRow } from './ImportDialog.tsx'
import type { FileEntry, UnitEntry } from './useImports.ts'

export interface ImportPlanFile {
  file: ChosenFile
  keep: 'copy' | 'link'
  tables: { unitId: string; name: string; choices: ImportChoices }[]
}

export interface ImportPlan {
  files: ImportPlanFile[]
  skipped: { name: string; reason: string }[]
  tableCount: number
  missingKeepFile: ChosenFile | null
}

/** Collects the readable, checked units to send to `import_files`, plus any skipped files. */
export function buildImportPlan(
  files: ChosenFile[],
  fileMap: Record<string, FileEntry>,
  unitMap: Record<string, UnitEntry>,
): ImportPlan {
  const planFiles: ImportPlanFile[] = []
  const skipped: { name: string; reason: string }[] = []
  let missingKeepFile: ChosenFile | null = null
  let tableCount = 0

  for (const file of files) {
    const info = fileMap[file.id]
    if (!info) continue
    if (info.status === 'error') {
      skipped.push({ name: file.name, reason: info.error ?? 'Cannot be read.' })
      continue
    }
    const unitIds = info.sheets.length > 0 ? info.sheets.map((sheet) => unitIdOf(file.id, sheet)) : [file.id]
    const tables: ImportPlanFile['tables'] = []
    for (const id of unitIds) {
      const unit = unitMap[id]
      if (!unit || !unit.included) continue
      if (unit.error) {
        skipped.push({ name: unit.sheet ?? file.name, reason: unit.error })
        continue
      }
      const tableName = (unit.sheet ?? fileStem(file.name)).slice(0, 200)
      tables.push({
        unitId: unit.id,
        name: tableName,
        choices: cleanChoices({ ...unit.choices, table_name: tableName }),
      })
    }
    if (tables.length === 0) continue
    if (!info.keep) {
      if (!missingKeepFile) missingKeepFile = file
      continue
    }
    planFiles.push({ file, keep: info.keep, tables })
    tableCount += tables.length
  }

  return { files: planFiles, skipped, tableCount, missingKeepFile }
}

async function formatRejectedNote(table: Table): Promise<string> {
  const examples = await askEngine('read_rejected', { table: table.id, start: 0, count: 3 })
  const head = `${many(table.rejected, 'cell')} could not be read and ${table.rejected === 1 ? 'was' : 'were'} left empty`
  const parts: string[] = []
  for (let i = 0; i < examples.file_row.length; i++) {
    const colName = table.columns.find((col) => col.id === examples.column[i])?.name
    const label = examples.text[i] ? `“${examples.text[i]}”` : examples.reason[i]
    parts.push(
      colName
        ? `${label} in row ${whole(examples.file_row[i])}, ${colName}`
        : `${label} in row ${whole(examples.file_row[i])}`,
    )
  }
  if (parts.length === 0) return `${head}.`
  return `${head}: ${parts.join('; ')}${table.rejected > parts.length ? '; …' : ''}.`
}

/** Runs `import_files` and fetches up to three rejected-cell examples for each new table that has any. */
export async function executeImport(
  plan: ImportPlan,
  signal: AbortSignal,
  onProgress: (state: ImportProgress) => void,
  attempt: <T>(work: () => Promise<T>) => Promise<T | undefined>,
): Promise<{ project: Project; rows: DoneTableRow[] }> {
  const answer = await askEngine(
    'import_files',
    {
      files: plan.files.map((item) => ({
        file: item.file.id,
        keep: item.keep,
        tables: item.tables.map((table) => table.choices),
      })),
    },
    { signal, onProgress },
  )

  const tableSources = plan.files.flatMap((item) => item.tables.map(() => ({ size: item.file.size, keep: item.keep })))
  const rows: DoneTableRow[] = []

  for (let i = 0; i < answer.added.length; i++) {
    const table = answer.project.tables.find((item) => item.id === answer.added[i])
    if (!table) continue
    const notes: string[] = []
    if (table.rejected > 0) {
      const rejectedNote = await attempt(() => formatRejectedNote(table))
      if (rejectedNote) notes.push(rejectedNote)
    }
    const source = tableSources[i]
    if (source && source.size > LARGE_FILE_BYTES) {
      notes.push(
        source.keep === 'link'
          ? 'Linked. Keep the original file where it is.'
          : 'The original was copied into the project.',
      )
    }
    rows.push({
      id: table.id,
      name: table.name,
      rows: table.rows,
      note: notes.join(' '),
      warn: table.rejected > 0,
    })
  }

  return { project: answer.project, rows }
}
