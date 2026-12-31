import { useEffect, useRef, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { EngineProblem, saveFigures, type FigureExport, type FolderNumber } from '../shared/engine.ts'
import { many } from '../shared/text.ts'
import type { PlannedFile } from './filesToMake.ts'

/** One file row shown in the export dialog. */
export interface ExportJobRow {
  name: string
  state: string
}

/** Active modal dialog state for an export run. */
export type ExportJob =
  | { phase: 'running'; folderId: FolderNumber; folderText: string; files: PlannedFile[]; done: number; stopping: boolean }
  | { phase: 'ask'; folderId: FolderNumber; folderText: string; existing: string[] }
  | { phase: 'noFolder'; folderId: FolderNumber; folderText: string; files: PlannedFile[] }
  | { phase: 'done'; folderId: FolderNumber; folderText: string; rows: ExportJobRow[] }

interface PendingExport {
  request: Omit<FigureExport, 'old'>
  files: PlannedFile[]
  folderText: string
}

/** Runs one figure export at a time, tracking progress, Stop/abort, old-file prompts and missing-folder prompts. */
export function useExportJob(onAfterExport: () => void) {
  const { say } = useApp()
  const [job, setJob] = useState<ExportJob | null>(null)
  const running = useRef<AbortController | null>(null)
  const pending = useRef<PendingExport | null>(null)
  const savedCount = useRef(0)

  useEffect(() => () => running.current?.abort(), [])

  const run = async (plan: PendingExport, old: FigureExport['old']) => {
    if (running.current || plan.files.length === 0) return
    pending.current = plan
    savedCount.current = 0
    const stop = new AbortController()
    running.current = stop
    setJob({
      phase: 'running',
      folderId: plan.request.folder,
      folderText: plan.folderText,
      files: plan.files,
      done: 0,
      stopping: false,
    })

    try {
      const result = await saveFigures(
        { ...plan.request, old },
        {
          signal: stop.signal,
          onProgress: (progress) => {
            savedCount.current = progress.done
            setJob((now) => (now?.phase === 'running' ? { ...now, done: progress.done } : now))
          },
        },
      )
      if (result.state === 'old files') {
        setJob({ phase: 'ask', folderId: plan.request.folder, folderText: plan.folderText, existing: result.names })
      } else if (result.state === 'no folder') {
        setJob({ phase: 'noFolder', folderId: plan.request.folder, folderText: plan.folderText, files: plan.files })
      } else {
        const rows: ExportJobRow[] = result.names.map((name, index) => ({
          name,
          state: plan.files[index]?.info ?? '',
        }))
        setJob({ phase: 'done', folderId: plan.request.folder, folderText: plan.folderText, rows })
      }
    } catch (error) {
      setJob(null)
      if (error instanceof EngineProblem && error.cancelled) {
        const saved = savedCount.current
        say(
          saved > 0
            ? `Stopped. ${many(saved, 'file')} ${saved === 1 ? 'was' : 'were'} already saved.`
            : 'Stopped. Nothing was saved.',
        )
      } else {
        say(error instanceof Error ? error.message : String(error))
      }
    } finally {
      running.current = null
      onAfterExport()
    }
  }

  /** Starts the last export again with another answer. */
  const again = (old: FigureExport['old'], changes?: Pick<PendingExport, 'folderText'>) => {
    const plan = pending.current
    if (plan) void run(changes ? { ...plan, ...changes, request: { ...plan.request, folder: 0 } } : plan, old)
  }
  return {
    job,
    start: (plan: PendingExport) => void run(plan, 'ask'),
    replace: () => again('replace'),
    keepBoth: () => again('keep'),
    retry: () => again('ask'),
    retryInProject: (folderText: string) => again('ask', { folderText }),
    stop: () => {
      setJob((now) => (now?.phase === 'running' ? { ...now, stopping: true } : now))
      running.current?.abort()
    },
    close: () => setJob(null),
  }
}
