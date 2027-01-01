import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { PaperCompiler } from '../../electron/paperCompiler.js'
import { askWithoutLatex } from '../../electron/paperWrites.js'

// Stands in for Tectonic. The text of the paper says what it does. `latex/tests` tests the real one.
const FAKE = `
const fs = require('node:fs'), path = require('node:path')
const options = process.argv.slice(2), file = options.at(-1), out = options[options.indexOf('--outdir') + 1], text = fs.readFileSync(file, 'utf8')
const result = path.join(out, path.basename(file, '.tex'))
fs.writeFileSync(path.join(process.env.TECTONIC_CACHE_DIR, '..', 'asked.json'), JSON.stringify({ options, folder: process.cwd(), files: process.env.TECTONIC_CACHE_DIR }))
if (text === 'endless') setInterval(() => {}, 1000)
else {
  console.error('words of Tectonic')
  fs.writeFileSync(result + '.log', 'log of ' + text)
  if (text === 'mistake') process.exit(1)
  if (text === 'sources') fs.writeFileSync(result + '.bbl', 'the list')
  fs.writeFileSync(result + '.pdf', text === 'no pdf' ? '<html>' : '%PDF-1.5 ' + text)
}`

let folder
let paper
let own
let data
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'inkscope-latex-'))
  ;[paper, own, data] = ['my paper é', 'app', 'data'].map((name) => path.join(folder, name))
  mkdirSync(paper)
  mkdirSync(path.join(own, 'files'), { recursive: true })
  for (const [name, text] of [['fake.cjs', FAKE], ['bundle.txt', 'https://example.test/files.tar\n'], ['version.txt', 'one\n'], ['files/amsmath.sty', 'ours']]) writeFileSync(path.join(own, name), text)
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const makeCompiler = (minutes) =>
  new PaperCompiler({ own, data, minutes, start: (_program, options, how) => spawn(process.execPath, [path.join(own, 'fake.cjs'), ...options], how) })
const write = (text, name = 'main.tex') => {
  writeFileSync(path.join(paper, name), text)
  return path.join(paper, name)
}
const asked = (place) => JSON.parse(readFileSync(path.join(place, 'asked.json'), 'utf8'))

test('a paper gives its PDF and its log, and nothing stays in its folder', async () => {
  const answer = await makeCompiler().compile({ file: write('hello') })
  assert.equal(answer.pdf.toString(), '%PDF-1.5 hello')
  assert.deepEqual([answer.log, answer.said.trim(), answer.late], ['log of hello', 'words of Tectonic', false])
  assert.equal(answer.list, null)
  const { options, folder: started, files } = asked(own)
  assert.equal(path.basename(started), 'my paper é')
  assert.equal(files, path.join(own, 'files'))
  for (const needed of ['--untrusted', '--only-cached', 'https://example.test/files.tar', './main.tex']) assert.ok(options.includes(needed), needed)
  assert.deepEqual([readdirSync(paper), readdirSync(data)], [['main.tex'], []])
})

test('the finished list of references comes with the PDF, and two compilers do not disturb each other', async () => {
  const other = new PaperCompiler({ own, data, result: 'other', start: (_program, options, how) => spawn(process.execPath, [path.join(own, 'fake.cjs'), ...options], how) })
  const [one, two] = await Promise.all([makeCompiler().compile({ file: write('sources') }), other.compile({ file: write('hello', 'b.tex') })])
  assert.deepEqual([one.list.toString(), two.list, two.pdf.toString()], ['the list', null, '%PDF-1.5 hello'])
})

test('a mistake and a broken result give no PDF', async () => {
  const compiler = makeCompiler()
  const mistake = await compiler.compile({ file: write('mistake') })
  assert.deepEqual([mistake.pdf, mistake.log], [null, 'log of mistake'])
  assert.equal((await compiler.compile({ file: write('no pdf') })).pdf, null)
})

test('a file name can never be an option', async () => {
  await makeCompiler().compile({ file: write('hello', '--help.tex') })
  assert.equal(asked(own).options.at(-1), './--help.tex')
})

test('a paper without an end is stopped after some time', async () => {
  const answer = await makeCompiler({ offline: 0.01, download: 1 }).compile({ file: write('endless') })
  assert.deepEqual([answer.pdf, answer.late], [null, true])
})

test('a newer compile stops the one before, and the user can stop it too', async () => {
  const compiler = makeCompiler()
  const first = compiler.compile({ file: write('endless', 'a.tex') })
  const second = compiler.compile({ file: write('hello') })
  await assert.rejects(first, (error) => error.cancelled)
  assert.ok((await second).pdf)
  const stop = new AbortController()
  const third = compiler.compile({ file: path.join(paper, 'a.tex'), signal: stop.signal })
  setTimeout(() => stop.abort(), 200)
  await assert.rejects(third, (error) => error.cancelled)
})

test('only a download may use the internet, and it changes a copy and not the app', async () => {
  const compiler = makeCompiler()
  await compiler.compile({ file: write('hello'), download: true })
  assert.ok(!asked(data).options.includes('--only-cached'))
  assert.equal(asked(data).files, path.join(data, 'files'))
  writeFileSync(path.join(data, 'files/new.sty'), 'downloaded')
  await compiler.compile({ file: write('hello') })
  assert.ok(asked(data).options.includes('--only-cached'))
  // A newer InkScope brings newer files, and the downloaded ones stay.
  writeFileSync(path.join(own, 'version.txt'), 'two')
  writeFileSync(path.join(own, 'files/amsmath.sty'), 'newer')
  await compiler.compile({ file: write('hello') })
  assert.equal(readFileSync(path.join(data, 'files/amsmath.sty'), 'utf8'), 'newer')
  assert.ok(existsSync(path.join(data, 'files/new.sty')))
})

test('a missing program says what to do', async () => {
  rmSync(path.join(own, 'bundle.txt'))
  await assert.rejects(() => makeCompiler().compile({ file: write('hello') }), /Install InkScope again/)
  writeFileSync(path.join(own, 'bundle.txt'), 'x')
  await assert.rejects(() => new PaperCompiler({ own, data }).compile({ file: write('hello') }), /Install InkScope again/)
})

test('LaTeX stops before a file of the paper is written, and waits until it is there', async () => {
  const compiler = makeCompiler()
  const file = write('endless')
  const first = compiler.compile({ file })
  while (!existsSync(path.join(own, 'asked.json'))) await new Promise((done) => setTimeout(done, 10))
  let second
  const answer = await compiler.stopFor(async () => {
    await assert.rejects(first, { cancelled: true })
    second = compiler.compile({ file })
    await new Promise((done) => setTimeout(done, 30))
    write('better')
    return 'written'
  })
  assert.equal(answer, 'written')
  assert.equal((await second).pdf.toString(), '%PDF-1.5 better')
  await assert.rejects(compiler.stopFor(async () => Promise.reject(new Error('The disk is full.'))), /full/)
  assert.equal((await compiler.compile({ file })).log, 'log of better')
})

test('only requests that write files of the paper stop LaTeX', async () => {
  const steps = []
  const ask = askWithoutLatex(async (operation) => steps.push(operation), { stopFor: (act) => steps.push('stop') && act() })
  for (const operation of ['library', 'paper_source', 'cite_items', 'save_paper_text']) await ask(operation, {})
  assert.deepEqual(steps, ['library', 'paper_source', 'stop', 'cite_items', 'stop', 'save_paper_text'])
})
