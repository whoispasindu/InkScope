import { Worker } from 'node:worker_threads'

const WORDS = {
  password: 'This password does not open the file.',
  damaged: 'This locked copy is damaged.',
  'other file': 'This is not a locked copy. InkScope opens files that were locked with a password in the age format.',
  'not the same': 'The locked copy is not the same as your project, so InkScope did not keep it. The disk may have a problem. Try another place.',
  ENOSPC: 'The disk is full. Free some space and try again.',
  ENOENT: 'The file or folder is not there any more.',
}
const OTHER_MISTAKE = 'InkScope may not read or write here. Another program may be using the file, or the folder is protected.'

/** A sentence for the user. `reason` comes from the worker, or is the code of a mistake of the system. */
export const wordsFor = (reason) => WORDS[reason] ?? OTHER_MISTAKE

/** Runs `lockingWorker.js` in its own thread: `{ job: 'lock' or 'unlock', source, target, password }`. An error has the `reason` that the worker gave. */
export function runLockingJob(job, { signal, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const stopped = () => Object.assign(new Error('Stopped.'), { cancelled: true })
    if (signal?.aborted) return reject(stopped())
    const worker = new Worker(new URL('./lockingWorker.js', import.meta.url), { workerData: job })
    let end = () => reject(new Error(wordsFor('damaged')))
    const stop = () => {
      end = () => reject(stopped())
      void worker.terminate()
    }
    signal?.addEventListener('abort', stop, { once: true })
    worker.on('message', ({ answer, reason, ...state }) => {
      if (answer) end = () => resolve(answer)
      else if (reason) end = () => reject(Object.assign(new Error(wordsFor(reason)), { reason }))
      else onProgress?.(state)
    })
    worker.on('error', (error) => (end = () => reject(error)))
    // Only now the files of the worker are closed.
    worker.on('exit', () => {
      signal?.removeEventListener('abort', stop)
      end()
    })
  })
}
