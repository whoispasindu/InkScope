/** Runs every part of the real-app test at the same time, each in an app of its own. Used by `pnpm test:app`. */
import { spawn } from 'node:child_process'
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

const codes = await Promise.all(['worksheet', 'graphs', 'pages', 'analysis', 'fitting', 'comparing', 'boxes'].map(run))
process.exitCode = codes.every((code) => code === 0) ? 0 : 1
