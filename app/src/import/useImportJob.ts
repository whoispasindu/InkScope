import { useEffect, useRef, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { askApp, EngineProblem } from '../shared/engine.ts'
import type { ImportJob } from './ImportDialog.tsx'
import { executeImport, type ImportPlan } from './runImport.ts'

/** Runs one import at a time and keeps what its dialog shows. */
export function useImportJob() {
  const { setProject, setOpenSheet, say, attempt } = useApp()
  const [job, setJob] = useState<ImportJob | null>(null)
  const [busy, setBusy] = useState(false)
  const running = useRef<AbortController | null>(null)
  useEffect(() => () => running.current?.abort(), [])

  /** Makes a project first if `newProject` has a name. Returns true if it was made. */
  const start = async (plan: ImportPlan, newProject: string | null) => {
    if (running.current || plan.tableCount === 0) return false
    let made = false
    const stop = new AbortController()
    running.current = stop
    setBusy(true)
    const files = plan.files.map((item) => ({ name: item.tables.length === 1 ? item.tables[0].name : item.file.name, size: item.file.size }))
    try {
      if (newProject !== null) {
        setProject(await askApp('createProject', newProject, 0))
        made = true
      }
      setJob({
        phase: 'running',
        startedAt: Date.now(),
        tableCount: plan.tableCount,
        files,
        progress: { file: 0, files: files.length, step: 'original', done: 0, rows: 0 },
        cancelling: false,
      })
      const done = await executeImport(plan, stop.signal, (progress) => setJob((now) => (now?.phase === 'running' ? { ...now, progress } : now)), attempt)
      setProject(done.project)
      setOpenSheet(done.rows[0]?.id ?? null)
      setJob({ phase: 'done', targetName: done.project.name, tables: done.rows, skipped: plan.skipped })
    } catch (error) {
      const cancelled = error instanceof EngineProblem && error.cancelled
      setJob(cancelled ? { phase: 'cancelled', tableCount: plan.tableCount, files } : null)
      if (!cancelled) say(error instanceof Error ? error.message : String(error))
    } finally {
      running.current = null
      setBusy(false)
    }
    return made
  }

  const cancel = () => {
    setJob((now) => (now?.phase === 'running' ? { ...now, cancelling: true } : now))
    running.current?.abort()
  }

  return { job, busy, start, cancel, close: () => setJob(null) }
}
