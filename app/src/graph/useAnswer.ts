import { useEffect, useRef, useState } from 'react'
import { EngineProblem } from '../shared/engine.ts'

/**
 * Asks the engine again each time `key` changes, and stops the older question. The last answer stays until the new one
 * is here, so nothing flickers. An error is kept as a sentence, because it says what the user should choose.
 */
export function useAnswer<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<{ key: string | null; value: T | null; problem: string }>({ key: null, value: null, problem: '' })
  const latest = useRef(load)
  useEffect(() => {
    latest.current = load
  })
  useEffect(() => {
    const stop = new AbortController()
    latest.current(stop.signal).then(
      (value) => stop.signal.aborted || setState({ key, value, problem: '' }),
      (error: unknown) => {
        if (stop.signal.aborted || (error instanceof EngineProblem && error.cancelled)) return
        setState({ key, value: null, problem: error instanceof Error ? error.message : String(error) })
      },
    )
    return () => stop.abort()
  }, [key])
  return { value: state.value, problem: state.problem, busy: state.key !== key }
}
