import { Icon } from '../shared/Icon.tsx'
import { useExport } from './exportContext.ts'
import type { PlannedFile } from './filesToMake.ts'

interface FolderLook {
  found: boolean
  there: string[]
}

interface FileTableProps {
  files: readonly PlannedFile[]
  statusText: string
  look: FolderLook | null
}

/** Collapsible table listing every file that will be created, its size and whether it already exists in the folder. */
export function FileTable({ files, statusText, look }: FileTableProps) {
  const { choices, toggleDock } = useExport()

  const stateOf = (name: string): { text: string; warn: boolean } => {
    if (!look) return { text: '–', warn: false }
    if (!look.found) return { text: 'Not found', warn: true }
    if (look.there.includes(name)) return { text: 'Already there', warn: true }
    return { text: 'New', warn: false }
  }

  return (
    <div className="export-files-dock">
      <div className="export-files-head">
        <Icon name="manuscript" size={16} color="var(--icon-blue)" />
        <strong>Files to make</strong>
        <span className="export-files-meta cut">
          {statusText}, in {choices.folder.text}
        </span>
        <button type="button" className="tool" onClick={toggleDock} aria-label="Hide the files" title="Hide the files">
          <Icon name="close" size={15} />
        </button>
      </div>

      <div className="export-files-scroll" tabIndex={0} role="region" aria-label="Files to make">
        <table className="export-files-table">
          <thead>
            <tr>
              <th className="export-col-file">File</th>
              <th className="export-col-from">From</th>
              <th>Size on paper</th>
              <th>Pixels</th>
              <th className="export-col-back">Background</th>
              <th className="export-col-text">Text</th>
              <th className="export-col-state">In the folder</th>
            </tr>
          </thead>
          <tbody>
            {files.map((file) => {
              const state = stateOf(file.name)
              const active = file.figureId === choices.openId
              return (
                <tr
                  key={`${file.figureId}:${file.kind}`}
                  className={active ? 'export-file-active' : undefined}
                  tabIndex={0}
                  onClick={() => choices.set({ openId: file.figureId })}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      choices.set({ openId: file.figureId })
                    }
                  }}
                >
                  <td className="export-file-name" title={file.name}>
                    {file.name}
                  </td>
                  <td title={file.from}>{file.from}</td>
                  <td>{file.paper}</td>
                  <td>{file.pixels}</td>
                  <td>{file.background}</td>
                  <td>{file.text}</td>
                  <td className={state.warn ? 'export-state-warn' : 'export-state-good'}>{state.text}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {files.length === 0 && <p className="export-files-empty">Nothing to make yet.</p>}
      </div>
    </div>
  )
}
