import { useEffect, useState } from 'react'
import { Dialog } from '../shared/controls.tsx'
import type { ImportProgress } from '../shared/engine.ts'
import { many } from '../shared/text.ts'

export interface RunningFileRow {
  name: string
  size: number
}

export interface DoneTableRow {
  id: string
  name: string
  rows: number
  note: string
  warn: boolean
}

export type ImportJob =
  | {
      phase: 'running'
      startedAt: number
      tableCount: number
      files: RunningFileRow[]
      progress: ImportProgress
      cancelling: boolean
    }
  | {
      phase: 'cancelled'
      tableCount: number
      files: RunningFileRow[]
    }
  | {
      phase: 'done'
      targetName: string
      tables: DoneTableRow[]
      skipped: { name: string; reason: string }[]
    }

interface ImportDialogProps {
  job: ImportJob
  onCancel: () => void
  onClose: () => void
  onOpenWorksheet: () => void
}

function estimateRemaining(job: Extract<ImportJob, { phase: 'running' }>, now: number): string | null {
  const elapsedMs = now - job.startedAt
  if (elapsedMs < 2000) return null
  const totalBytes = job.files.reduce((sum, item) => sum + Math.max(1, item.size), 0)
  if (totalBytes <= 0) return null
  const doneBefore = job.files.slice(0, job.progress.file).reduce((sum, item) => sum + Math.max(1, item.size), 0)
  const currentSize = Math.max(1, job.files[job.progress.file]?.size ?? 1)
  const fileShare = job.progress.step === 'original' ? job.progress.done * 0.5 : 0.5 + job.progress.done * 0.5
  const share = Math.min(1, Math.max(0, (doneBefore + currentSize * fileShare) / totalBytes))
  if (share <= 0.01 || share >= 1) return null
  const leftSeconds = Math.max(1, Math.ceil(((elapsedMs / 1000) * (1 - share)) / share))
  return leftSeconds < 60 ? many(leftSeconds, 'second') : many(Math.ceil(leftSeconds / 60), 'minute')
}

/** Modal dialog showing real import progress, cancellation, or the list of imported tables. */
export function ImportDialog({ job, onCancel, onClose, onOpenWorksheet }: ImportDialogProps) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (job.phase !== 'running') return
    const timer = window.setInterval(() => setNow(Date.now()), 400)
    return () => window.clearInterval(timer)
  }, [job.phase])

  if (job.phase === 'running') {
    const remaining = estimateRemaining(job, now)
    const subtitle = remaining
      ? `About ${remaining} left. If you cancel, nothing is added.`
      : 'If you cancel, nothing is added.'

    return (
      <Dialog title={`Importing ${many(job.tableCount, 'table')}`} width={560} onClose={onCancel}>
        <p role="status" className="import-job-text">
          {subtitle}
        </p>
        <div className="import-job-list">
          {job.files.map((item, index) => {
            const done = index < job.progress.file
            const busy = index === job.progress.file
            const pct = Math.round(job.progress.done * 100)
            const state = done
              ? 'Done'
              : busy
                ? job.progress.step === 'original'
                  ? 'Reading the file'
                  : job.progress.rows > 0
                    ? many(job.progress.rows, 'row')
                    : 'Reading'
                : 'Waiting'
            return (
              <div className="import-job-row" key={`${item.name}-${index}`}>
                <div className="import-job-head">
                  <span className="import-job-name cut" title={item.name}>
                    {item.name}
                  </span>
                  <span className="import-job-state">{state}</span>
                </div>
                {busy && (
                  <div
                    role="progressbar"
                    aria-label={item.name}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="import-progress"
                  >
                    <div className="import-progress-bar" style={{ width: `${pct}%` }} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div className="foot">
          <button className="box" disabled={job.cancelling} onClick={onCancel}>
            {job.cancelling ? 'Cancelling…' : 'Cancel import'}
          </button>
        </div>
      </Dialog>
    )
  }

  if (job.phase === 'cancelled') {
    return (
      <Dialog title="Import cancelled" width={560} onClose={onClose}>
        <p role="status" className="import-job-text">
          Nothing was added to the project. Your settings are still here.
        </p>
        <div className="import-job-list">
          {job.files.map((item, index) => (
            <div className="import-job-row" key={`${item.name}-${index}`}>
              <div className="import-job-head">
                <span className="import-job-name cut" title={item.name}>
                  {item.name}
                </span>
                <span className="import-job-state">Not added</span>
              </div>
            </div>
          ))}
        </div>
        <div className="foot">
          <button className="main" onClick={onClose}>
            Back to the settings
          </button>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog title={`${many(job.tables.length, 'table')} imported`} width={560}>
      <p role="status" className="import-job-text">
        Added to “{job.targetName}”.
      </p>
      <div className="import-job-list">
        {job.tables.map((row) => (
          <div className="import-job-row" key={row.id}>
            <div className="import-job-head">
              <span className="import-job-name cut" title={row.name}>
                {row.name}
              </span>
              <span className="import-job-state">{many(row.rows, 'row')}</span>
            </div>
            {row.note && <div className={row.warn ? 'import-job-note import-warn' : 'import-job-note'}>{row.note}</div>}
          </div>
        ))}
        {job.skipped.map((row, index) => (
          <div className="import-job-row" key={`skipped-${index}`}>
            <div className="import-job-head">
              <span className="import-job-name cut" title={row.name}>
                {row.name}
              </span>
              <span className="import-job-state">Skipped</span>
            </div>
            <div className="import-job-note import-warn">{row.reason}</div>
          </div>
        ))}
      </div>
      <div className="foot">
        <button className="main" onClick={onOpenWorksheet}>
          Open worksheet
        </button>
      </div>
    </Dialog>
  )
}
