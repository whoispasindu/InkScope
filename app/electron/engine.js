import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

/**
 * Starts the Python worker and talks to it over a private pipe: one JSON object per line.
 * A long job also sends lines with `progress` before its answer.
 */
export function startEngine(file) {
  const child = spawn(file, [], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true })
  const waiting = new Map()
  let nextId = 1
  let stopped = null

  const stop = (error) => {
    stopped ??= error
    for (const { reject } of waiting.values()) reject(stopped)
    waiting.clear()
  }
  child.on('error', stop)
  child.on('exit', (code) => stop(new Error(`The calculation engine stopped (code ${code}).`)))
  child.stdin.on('error', stop)

  createInterface({ input: child.stdout }).on('line', (line) => {
    const answer = JSON.parse(line)
    const request = waiting.get(answer.id)
    if (!request) return
    if ('progress' in answer) return request.onProgress?.(answer.progress)
    waiting.delete(answer.id)
    if ('error' in answer) request.reject(new Error(answer.error))
    else request.resolve(answer.result)
  })

  return {
    pid: child.pid,
    /** An AbortSignal stops a long job. */
    ask(op, values = {}, { onProgress, signal } = {}) {
      if (stopped) return Promise.reject(stopped)
      const id = nextId++
      const send = (request) => child.stdin.write(JSON.stringify(request) + '\n')
      const cancel = () => send({ op: 'cancel', job: id })
      return new Promise((resolve, reject) => {
        waiting.set(id, { resolve, reject, onProgress })
        send({ ...values, id, op })
        if (signal?.aborted) cancel()
        else signal?.addEventListener('abort', cancel, { once: true })
      }).finally(() => signal?.removeEventListener('abort', cancel))
    },
    // The worker exits by itself when its input closes.
    close: () => child.stdin.end(),
  }
}
