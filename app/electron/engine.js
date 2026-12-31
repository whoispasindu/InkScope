import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

/**
 * Starts the Python worker and talks to it over a private pipe: one JSON object per line.
 * A long job also sends lines with `progress` before its answer. A line with `event` answers nothing: it is news.
 */
export function startEngine(file, { onEvent, fontsFolder } = {}) {
  // Matplotlib keeps its list of fonts there, so the first final figure of each start is fast.
  const env = fontsFolder ? { ...process.env, MPLCONFIGDIR: fontsFolder } : process.env
  const child = spawn(file, [], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true, env })
  const waiting = new Map()
  let nextId = 1
  let stopped = null

  const stop = (error) => {
    if (stopped) return
    stopped = error
    for (const { reject } of waiting.values()) reject(stopped)
    waiting.clear()
    onEvent?.({ event: 'stopped' })
  }
  child.on('error', stop)
  child.on('exit', () => stop(new Error('The calculation engine stopped. Close InkScope and start it again. Your saved data is safe.')))
  child.stdin.on('error', stop)

  createInterface({ input: child.stdout }).on('line', (line) => {
    const answer = JSON.parse(line)
    if ('event' in answer) return onEvent?.(answer)
    const request = waiting.get(answer.id)
    if (!request) return
    if ('progress' in answer) return request.onProgress?.(answer.progress)
    waiting.delete(answer.id)
    if ('error' in answer) request.reject(Object.assign(new Error(answer.error), { cancelled: answer.cancelled === true }))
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
    // The worker saves the last changes and exits by itself when its input closes.
    close: () => child.stdin.end(),
  }
}
