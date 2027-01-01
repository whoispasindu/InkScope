import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { pagesIn, Submissions, unknownNames } from '../../electron/submissions.js'

let folder
beforeEach(() => (folder = mkdtempSync(path.join(tmpdir(), 'inkscope-submission-'))))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const PDF = Buffer.from('%PDF-1.5')
const GOOD = { pdf: PDF, list: null, log: 'Output written on main.xdv (2 pages, 100 bytes).', said: '', late: false }

/** A check with an engine and a compiler that only record what they are asked */
function makeCheck({ findings = [], kept = [], made = [GOOD], has_list = false } = {}) {
  const asked = []
  const compiled = []
  const ask = async (operation, values) => {
    asked.push([operation, values])
    if (operation === 'check_submission') return { findings, about: { answers: { kept } } }
    if (operation === 'unpack_submission') {
      assert.deepEqual(readdirSync(values.path), []) // Always a new empty folder
      writeFileSync(path.join(values.path, 'main.tex'), '')
      return { main: 'main.tex', has_list }
    }
    if (operation === 'add_list_to_submission') return { added: readFileSync(values.path, 'utf8') === 'the list' }
    if (operation === 'keep_submission') return { kept: readFileSync(values.path, 'latin1'), pages: values.pages }
    return {}
  }
  const compiler = {
    compile: async ({ file, ...more }) => {
      compiled.push([file, Object.keys(more)])
      return made[Math.min(compiled.length, made.length) - 1]
    },
  }
  const room = path.join(folder, 'room')
  const submissions = new Submissions({ ask, compiler, room, papers: { folder: 'paper' }, projects: { current: { folder } } })
  return { asked, compiled, room, submissions, names: () => asked.map(([operation]) => operation) }
}

test('a ZIP without problems is compiled in an empty folder and then kept', async () => {
  const { asked, compiled, names, room, submissions } = makeCheck()
  const steps = []
  const answer = await submissions.check({ by_author: true }, { onProgress: (step) => steps.push(step) })
  assert.deepEqual(names(), ['check_submission', 'unpack_submission', 'keep_submission'])
  assert.deepEqual([answer.findings, answer.failed, answer.about], [[], null, { kept: '%PDF-1.5', pages: 2 }])
  assert.deepEqual([steps, asked[0][1]], [[{ step: 'build' }], { by_author: true, folder: 'paper' }])
  assert.deepEqual(compiled[0][1], ['signal']) // Never a download
  assert.deepEqual(readdirSync(room), [])
})

test('the list of references goes into the ZIP, and then this ZIP is compiled again', async () => {
  const { compiled, names, submissions } = makeCheck({ has_list: true, made: [{ ...GOOD, list: Buffer.from('the list') }, GOOD] })
  await submissions.check({ by_author: true })
  assert.deepEqual(names(), ['check_submission', 'unpack_submission', 'add_list_to_submission', 'unpack_submission', 'keep_submission'])
  assert.notEqual(path.dirname(compiled[0][0]), path.dirname(compiled[1][0]))
})

test('nothing is compiled while something must be repaired, or if the author did not ask for the check', async () => {
  for (const [options, by_author] of [[{ findings: [{ kind: 'missing' }] }, true], [{}, false]]) {
    const { compiled, submissions } = makeCheck(options)
    assert.equal((await submissions.check({ by_author })).failed, null)
    assert.deepEqual(compiled, [])
  }
})

test('a ZIP that makes no PDF is never kept', async () => {
  const { names, submissions } = makeCheck({ made: [{ pdf: null, list: null, log: '! Undefined control sequence.', said: 'x', late: false }] })
  assert.deepEqual((await submissions.check({ by_author: true })).failed, { log: '! Undefined control sequence.', said: 'x', late: false })
  assert.ok(!names().includes('keep_submission'))
})

test('question marks in the PDF are a question, until the author answers it', async () => {
  const log = `LaTeX Warning: Citation \`Sun2012' on page 1 undefined on input line 4.\n${GOOD.log}`
  const { submissions } = makeCheck({ made: [{ ...GOOD, log }] })
  const [found] = (await submissions.check({ by_author: true })).findings
  assert.deepEqual([found.check, found.kind, found.ask, found.names, found.count], ['build', 'unknown', true, ['Sun2012'], 1])
  const again = makeCheck({ made: [{ ...GOOD, log }], kept: [found.stamp] })
  assert.deepEqual((await again.submissions.check({ by_author: true })).findings, [])
  assert.ok(again.names().includes('keep_submission'))
})

test('the log says which names are unknown, also over two lines, and how many pages there are', () => {
  const long = `LaTeX Warning: Reference \`fig:${'x'.repeat(60)}' on page 1 undefined on input line 12.`
  const log = `${long.slice(0, 79)}\n${long.slice(79)}\nPackage natbib Warning: Citation \`B' on page 2 undefined on input line 3.\nLaTeX Warning: Label \`c' multiply defined.\n`
  assert.deepEqual(unknownNames(log), ['B', `fig:${'x'.repeat(60)}`])
  assert.deepEqual([pagesIn('Output written on main.xdv (1 page, 5 bytes).'), pagesIn('nothing')], [1, 0])
})

test('a screen can send no path and no unknown request', async () => {
  const { asked, submissions } = makeCheck()
  const bad = [
    ['keep_submission', { path: 'x', pages: 1 }], ['unpack_submission', { path: 'x' }], ['check_submission', { by_author: true }], ['save_submission', {}], ['constructor', {}], ['submission', { folder: 'x' }],
    ['copy_picture_in', { file: 'main.tex', line: 1, name: 'a', path: 'C:/x' }], ['decide_submission', { answers: { put_in: [], private_out: 1, comments_out: false, kept: [] } }],
  ]
  for (const [operation, values] of bad) await assert.rejects(async () => submissions.ask(operation, values), /not allowed/, operation)
  assert.deepEqual(asked, [])
  await submissions.ask('copy_picture_in', { file: 'main.tex', line: 1, name: 'a' })
  await submissions.usePicture({ file: 'main.tex', line: 1, name: 'a' }, 'C:/a.png')
  assert.deepEqual(asked.map(([, values]) => values.path), ['', 'C:/a.png'])
})

test('the name for the save window has no folder, and no name saves nothing', async () => {
  const { asked, submissions } = makeCheck()
  let shown
  assert.equal(await submissions.save({ ready: true, name: '../../Strength.zip' }, async (name) => ((shown = name), null)), null)
  assert.deepEqual([shown, asked], ['Strength.zip', []])
  const saved = await submissions.save({ ready: false, name: 'a.zip' }, async () => path.join(folder, 'b.zip'))
  assert.deepEqual([saved.name, saved.folder, asked[0][1].ready], ['b.zip', folder, false])
})

test('the PDF of the ZIP comes from the project', async () => {
  const { submissions } = makeCheck()
  assert.equal(await submissions.pdf(), null)
  mkdirSync(path.join(folder, 'paper', 'submission'), { recursive: true })
  writeFileSync(path.join(folder, 'paper', 'submission', 'checked.pdf'), PDF)
  assert.deepEqual((await submissions.pdf()).pdf, PDF)
  assert.ok(existsSync(folder))
})
