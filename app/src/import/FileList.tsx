import { Select } from '../shared/controls.tsx'
import type { ChosenFile, Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { fileSize, many } from '../shared/text.ts'
import { needsLook } from './checkSentences.ts'
import { LARGE_FILE_BYTES, unitIdOf } from './helpers.ts'
import type { FileEntry, UnitEntry } from './useImports.ts'

export type ImportTarget = 'current' | 'new'

interface FileListProps {
  files: ChosenFile[]
  fileMap: Record<string, FileEntry>
  unitMap: Record<string, UnitEntry>
  activeId: string | null
  project: Project | null
  into: ImportTarget
  projectName: string
  onSelect: (unitOrFileId: string) => void
  onToggleSheet: (unitId: string) => void
  onRemoveFile: (fileId: string) => void
  onChooseFiles: () => void
  onHide: () => void
  onIntoChange: (value: ImportTarget) => void
  onProjectNameChange: (value: string) => void
}

function fileSummary(
  file: ChosenFile,
  entry: FileEntry | undefined,
  unitMap: Record<string, UnitEntry>,
): { subtitle: string; warn: boolean; icon: 'warn' | 'sheets' | 'page'; iconClass: string } {
  if (entry?.status === 'error') {
    return { subtitle: 'Cannot be read', warn: true, icon: 'warn', iconClass: 'import-file-icon-bad' }
  }
  if (entry && entry.sheets.length > 0) {
    const units = entry.sheets.map((sheet) => unitMap[unitIdOf(file.id, sheet)])
    const included = units.filter((unit) => unit?.included)
    if (file.size > LARGE_FILE_BYTES && entry.keep === null) {
      return { subtitle: `${fileSize(file.size)}, copy or link?`, warn: true, icon: 'sheets', iconClass: 'import-file-icon-excel' }
    }
    const anyLook = included.some((unit) => unit && (unit.error || (unit.preview && needsLook(unit.preview, true))))
    if (anyLook) {
      return { subtitle: `${many(included.length, 'sheet')}, needs a look`, warn: true, icon: 'sheets', iconClass: 'import-file-icon-excel' }
    }
    return {
      subtitle: `${many(included.length, 'sheet')} chosen, ${fileSize(file.size)}`,
      warn: false,
      icon: 'sheets',
      iconClass: 'import-file-icon-excel',
    }
  }
  const unit = unitMap[file.id]
  if (unit?.error) {
    return { subtitle: 'Cannot be read', warn: true, icon: 'warn', iconClass: 'import-file-icon-bad' }
  }
  if (file.size > LARGE_FILE_BYTES && entry?.keep === null) {
    return { subtitle: `${fileSize(file.size)}, copy or link?`, warn: true, icon: 'page', iconClass: 'import-file-icon-text' }
  }
  if (unit?.preview && needsLook(unit.preview, false)) {
    return { subtitle: 'Needs a look', warn: true, icon: 'page', iconClass: 'import-file-icon-text' }
  }
  return { subtitle: `Text, ${fileSize(file.size)}`, warn: false, icon: 'page', iconClass: 'import-file-icon-text' }
}

/** Left sidebar showing the chosen files, Excel sheet checkboxes, and target project. */
export function FileList({
  files,
  fileMap,
  unitMap,
  activeId,
  project,
  into,
  projectName,
  onSelect,
  onToggleSheet,
  onRemoveFile,
  onChooseFiles,
  onHide,
  onIntoChange,
  onProjectNameChange,
}: FileListProps) {
  const intoOptions: readonly (readonly [ImportTarget, string])[] = project
    ? [
        ['current', project.name],
        ['new', 'A new project'],
      ]
    : [['new', 'A new project']]
  const effectiveInto: ImportTarget = project ? into : 'new'

  return (
    <nav className="sidebar" aria-label="Files to import">
      <div className="sidebar-head">
        <h2>Files to import</h2>
        <button className="tool" onClick={onChooseFiles} title="Add files" aria-label="Add files">
          <Icon name="plus" />
        </button>
        <button className="tool" onClick={onHide} title="Hide the file list" aria-label="Hide the file list">
          <Icon name="leftPanel" />
        </button>
      </div>

      <div className="import-files-scroll">
        {files.map((file) => {
          const entry = fileMap[file.id]
          const sheets = entry?.sheets ?? []
          const isExcel = sheets.length > 0
          const summary = fileSummary(file, entry, unitMap)
          const selected = !isExcel && activeId === file.id
          return (
            <div key={file.id}>
              <div className="import-file-row">
                <button
                  className="leaf import-file-btn"
                  aria-current={selected ? 'true' : undefined}
                  title={file.name}
                  onClick={() => onSelect(isExcel ? unitIdOf(file.id, sheets[0]) : file.id)}
                >
                  <span className={summary.iconClass}>
                    <Icon name={summary.icon} />
                  </span>
                  <span className="import-file-meta">
                    <span className="cut">{file.name}</span>
                    <span className={summary.warn ? 'import-file-sub import-warn cut' : 'import-file-sub cut'}>{summary.subtitle}</span>
                  </span>
                </button>
                <button
                  className="tool import-file-remove"
                  title="Do not import this file"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => onRemoveFile(file.id)}
                >
                  <Icon name="close" size={14} />
                </button>
              </div>
              {sheets.map((sheet) => {
                const id = unitIdOf(file.id, sheet)
                const unit = unitMap[id]
                const checked = unit?.included ?? true
                return (
                  <div className="import-sheet-row" key={id}>
                    <button
                      className="tick"
                      role="checkbox"
                      aria-checked={checked}
                      aria-label={`Import ${sheet}`}
                      onClick={() => onToggleSheet(id)}
                    >
                      <Icon name="tick" size={13} />
                    </button>
                    <button
                      className="leaf import-sheet-btn"
                      aria-current={activeId === id ? 'true' : undefined}
                      title={sheet}
                      onClick={() => onSelect(id)}
                    >
                      <span>{sheet}</span>
                    </button>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      <div className="import-into">
        <label>
          Import into
          <Select value={effectiveInto} options={intoOptions} label="Import into" onChange={onIntoChange} />
        </label>
        {effectiveInto === 'new' && (
          <label>
            Project name
            <input
              value={projectName}
              aria-label="Project name"
              spellCheck={false}
              onChange={(event) => onProjectNameChange(event.target.value)}
            />
          </label>
        )}
      </div>
    </nav>
  )
}
