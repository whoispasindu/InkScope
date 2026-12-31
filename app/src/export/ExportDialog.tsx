import { Dialog } from '../shared/controls.tsx'
import type { FolderNumber } from '../shared/engine.ts'
import { many } from '../shared/text.ts'
import type { ExportJob } from './useExportJob.ts'

interface ExportDialogProps {
  job: ExportJob
  onClose: () => void
  onReplace: () => void
  onKeepBoth: () => void
  onRetry: () => void
  onUseProject: () => void
  onStop: () => void
  onOpenFolder: (folder: FolderNumber) => void
}

/** Modal dialog for export confirmations, missing-folder recovery, live progress and finished summary. */
export function ExportDialog({
  job,
  onClose,
  onReplace,
  onKeepBoth,
  onRetry,
  onUseProject,
  onStop,
  onOpenFolder,
}: ExportDialogProps) {
  if (job.phase === 'ask') {
    const count = job.existing.length
    return (
      <Dialog title="Replace the old file?" width={500} onClose={onClose}>
        <p role="status" className="export-job-text">
          {many(count, 'file')} with {count === 1 ? 'this name is' : 'these names are'} already in {job.folderText}.
        </p>
        <div className="export-job-list">
          {job.existing.map((name) => (
            <div className="export-job-row" key={name}>
              <span className="export-job-name">{name}</span>
              <span className="export-job-state">Already there</span>
            </div>
          ))}
        </div>
        <div className="foot">
          <button type="button" className="box big" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="box big" onClick={onReplace}>
            Replace
          </button>
          <button type="button" className="main big" onClick={onKeepBoth}>
            Keep both
          </button>
        </div>
      </Dialog>
    )
  }

  if (job.phase === 'noFolder') {
    return (
      <Dialog title="InkScope cannot save there" width={500} onClose={onClose}>
        <p role="status" className="export-job-text">
          The folder {job.folderText} was not found. Is the drive connected? Nothing was saved.
        </p>
        <div className="export-job-list">
          {job.files.map((file) => (
            <div className="export-job-row" key={`${file.figureId}:${file.kind}`}>
              <span className="export-job-name">{file.name}</span>
              <span className="export-job-state">Not saved</span>
            </div>
          ))}
        </div>
        <div className="foot">
          <button type="button" className="box big" onClick={onRetry}>
            Try again
          </button>
          <button type="button" className="main big" onClick={onUseProject}>
            Save in the project
          </button>
        </div>
      </Dialog>
    )
  }

  if (job.phase === 'running') {
    return (
      <Dialog title={`Exporting ${many(job.files.length, 'file')}`} width={500}>
        <p role="status" className="export-job-text">
          Saving in {job.folderText}
        </p>
        <div className="export-job-list">
          {job.files.map((file, index) => {
            const state = index < job.done ? file.info : index === job.done ? 'Saving…' : 'Waiting'
            return (
              <div className="export-job-row" key={`${file.figureId}:${file.kind}`}>
                <span className="export-job-name">{file.name}</span>
                <span className="export-job-state">{state}</span>
              </div>
            )
          })}
        </div>
        <div className="foot">
          <button type="button" className="box big" disabled={job.stopping} onClick={onStop}>
            {job.stopping ? 'Stopping…' : 'Stop'}
          </button>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog title={`${many(job.rows.length, 'file')} exported`} width={500} onClose={onClose}>
      <p role="status" className="export-job-text">
        Saved in {job.folderText}
      </p>
      <div className="export-job-list">
        {job.rows.map((row, index) => (
          <div className="export-job-row" key={`${row.name}-${index}`}>
            <span className="export-job-name">{row.name}</span>
            <span className="export-job-state">{row.state}</span>
          </div>
        ))}
      </div>
      <div className="foot">
        <button type="button" className="box big" onClick={() => onOpenFolder(job.folderId)}>
          Open folder
        </button>
        <button type="button" className="main big" onClick={onClose}>
          Done
        </button>
      </div>
    </Dialog>
  )
}
