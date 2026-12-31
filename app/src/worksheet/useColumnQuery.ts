import { useEffect, useState } from 'react'
import { useApp } from '../shared/app.ts'
import type { Table } from '../shared/engine.ts'

/** Asks the engine about the selected column after a short pause, aborting any older request. */
export function useColumnQuery<T>(
  table: Table,
  columnId: string,
  load: (tableId: string, columnId: string, signal: AbortSignal) => Promise<T>,
): { ready: boolean; value: T | undefined } {
  const { attempt } = useApp()
  const target = `${table.id}\0${columnId}`
  const [state, setState] = useState<{ target: string; value: T | undefined } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void attempt(() => load(table.id, columnId, controller.signal)).then((value) => {
        if (controller.signal.aborted) return
        setState((now) => (value === undefined && now?.target === target ? now : { target, value }))
      })
    }, 120)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [attempt, table, columnId, target, load])

  if (state?.target !== target) return { ready: false, value: undefined }
  return { ready: true, value: state.value }
}
