/**
 * Runs every part of the real-app test, each in an app of its own. Used by `pnpm test:app`.
 * One part for each processor and each 4 GB of memory runs at the same time. With more, the apps wait for each other and run out of time.
 */
import { spawn } from 'node:child_process'
import { availableParallelism, totalmem } from 'node:os'
import electron from 'electron'

const more = process.argv.slice(2)
const run = (part) =>
  new Promise((done) => {
    const test = spawn(electron, [`${import.meta.dirname}/${part}.js`, ...more])
    let text = ''
    for (const output of [test.stdout, test.stderr]) output.on('data', (piece) => (text += piece))
    test.on('close', (code) => {
      console.log(`${part}: ${code === 0 ? 'passed' : `failed (${code})`}\n${text}`)
      done(code)
    })
  })

// The slowest parts first, so that none of them runs alone at the end
const waiting = ['write', 'library', 'locked', 'submission', 'paper', 'paperFiles', 'boxes', 'pages', 'graphs', 'comparing', 'worksheet', 'analysis', 'fitting']
const codes = []
const runWaiting = async () => {
  while (waiting.length) codes.push(await run(waiting.shift()))
}
const atOnce = Math.min(availableParallelism(), Math.max(3, Math.floor(totalmem() / 4e9)))
await Promise.all(Array.from({ length: atOnce }, runWaiting))
process.exitCode = codes.every((code) => code === 0) ? 0 : 1
