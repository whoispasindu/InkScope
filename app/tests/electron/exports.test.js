import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { Exports } from '../../electron/exports.js'

const table = '0123456789ab'
const figure = 'fedcba987654'
const lines = { color: '#000000', width: 0.5, ends: [] }
const box = { left: 0, top: 0, width: 50, height: 40 }
const marks = {
  panels: [{ place: 0, plot: box, bar_width: 2, grid: lines, frame: lines, marks: lines, legend: null, texts: [] }],
  texts: [],
}
const figureExport = {
  folder: 0,
  dpi: 300,
  transparent: false,
  svg_text: true,
  old: 'ask',
  figures: [{ figure, width: 170, name: 'Fig 1', marks, kinds: ['png'] }],
}

let folder
beforeEach(() => (folder = mkdtempSync(path.join(tmpdir(), 'inkscope-exports-'))))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

/** Fake engine and projects that record every request sent to the engine. */
function makeExports() {
  const asked = []
  const ask = async (operation, values, job) => {
    asked.push([operation, values, job])
    if (operation === 'look_for_files') return { found: true, there: [] }
    if (operation === 'save_figures') return { state: 'saved', names: [] }
    if (operation === 'save_results') return { rows: 3 }
    if (operation === 'save_sheet') return { rows: 5, hidden: 1 }
    throw new Error(`Unexpected operation: ${operation}`)
  }
  const projects = { current: { folder: path.join(folder, 'project') } }
  return { asked, projects, exports: new Exports({ ask, projects }) }
}

test('a folder number that was never chosen is refused and ask is not called', () => {
  const { asked, exports } = makeExports()
  assert.throws(() => exports.look({ folder: 1, names: ['Fig 1.png'] }), /Choose the folder again/)
  assert.throws(() => exports.saveFigures({ ...figureExport, folder: 1 }, 4), /Choose the folder again/)
  assert.throws(() => exports.folder(1), /Choose the folder again/)
  assert.deepEqual(asked, [])
})

test('the screen can never send a path', async () => {
  const { asked, exports } = makeExports()
  assert.throws(() => exports.look({ folder: 'C:/secret', names: [] }), /not allowed/)
  assert.throws(() => exports.look({ folder: 0, path: 'C:/secret', names: [] }), /not allowed/)
  assert.throws(() => exports.saveFigures({ ...figureExport, folder: 'C:/secret' }), /not allowed/)
  assert.throws(() => exports.saveFigures({ ...figureExport, folder: 0, path: 'C:/secret' }), /not allowed/)
  await assert.rejects(exports.saveSheet({ table, name: 'Data', path: 'C:/secret' }, async () => path.join(folder, 'x.csv')), /not allowed/)
  assert.throws(() => exports.folder('C:/secret'), /Choose the folder again/)
  assert.deepEqual(asked, [])
})

test('folder 0 goes to the engine as the normal folder, and chosen folders use their path', async () => {
  const { asked, projects, exports } = makeExports()
  await exports.look({ folder: 0, names: ['Fig 1.png'] })
  await exports.saveFigures(figureExport, 7)
  assert.equal(exports.folder(0), path.join(projects.current.folder, 'figures'))

  const chosenDir = path.join(folder, 'chosen')
  assert.deepEqual(exports.keepFolder(chosenDir), { id: 1, folder: chosenDir })
  assert.equal(exports.folder(1), chosenDir)
  await exports.look({ folder: 1, names: ['Fig 2.png'] })

  assert.deepEqual(asked, [
    ['look_for_files', { folder: '', names: ['Fig 1.png'] }, undefined],
    ['save_figures', { dpi: 300, transparent: false, svg_text: true, old: 'ask', figures: figureExport.figures, folder: '' }, 7],
    ['look_for_files', { folder: chosenDir, names: ['Fig 2.png'] }, undefined],
  ])
})

test('saveSheet returns null when cancelled, adds .csv when missing, and returns only the file name', async () => {
  const { asked, exports } = makeExports()
  let suggested
  const cancelled = await exports.saveSheet(
    { table, name: 'Tensile' },
    async (name) => {
      suggested = name
      return null
    },
    1,
  )
  assert.equal(suggested, 'Tensile.csv')
  assert.equal(cancelled, null)
  assert.deepEqual(asked, [])

  const target = path.join(folder, 'results')
  const saved = await exports.saveSheet({ table, name: 'Tensile' }, async () => target, 2)
  assert.deepEqual(saved, { rows: 5, hidden: 1, file: 'results.csv' })

  const tsvTarget = path.join(folder, 'results.tsv')
  writeFileSync(tsvTarget, 'a\tb\n')
  const savedTsv = await exports.saveSheet({ table, name: 'Tensile' }, async () => tsvTarget, 3)
  assert.deepEqual(savedTsv, { rows: 5, hidden: 1, file: 'results.tsv' })

  assert.deepEqual(asked, [
    ['save_sheet', { table, path: `${target}.csv` }, 2],
    ['save_sheet', { table, path: tsvTarget }, 3],
  ])
})

test('saveResults sends the ID of the report and the chosen file, never a path of the screen', async () => {
  const { asked, exports } = makeExports()
  await assert.rejects(exports.saveResults({ analysis: table, name: 'Fit', path: 'C:/secret' }, async () => 'x.csv'), /not allowed/)
  assert.equal(await exports.saveResults({ analysis: table, name: 'Fit' }, async () => null), null)
  assert.deepEqual(asked, [])
  const target = path.join(folder, 'fit')
  assert.deepEqual(await exports.saveResults({ analysis: table, name: 'Fit' }, async () => target), { rows: 3, file: 'fit.csv' })
  assert.deepEqual(asked, [['save_results', { analysis: table, path: `${target}.csv` }, undefined]])
})

test('saveSheet refuses an existing file when .csv was added', async () => {
  const { asked, exports } = makeExports()
  writeFileSync(path.join(folder, 'existing.csv'), 'a,b\n')
  await assert.rejects(
    exports.saveSheet({ table, name: 'Existing' }, async () => path.join(folder, 'existing'), 4),
    /already a file with the name “existing\.csv”/,
  )
  assert.deepEqual(asked, [])
})

test('saveSheet replaces strange letters in the suggested name', async () => {
  const { exports } = makeExports()
  const seen = []
  const capture = (name) => {
    seen.push(name)
    return null
  }
  await exports.saveSheet({ table, name: '../weird:name*?' }, capture)
  await exports.saveSheet({ table, name: '   ' }, capture)
  await exports.saveSheet({ table, name: 'a'.repeat(100) }, capture)
  assert.deepEqual(seen, ['.._weird_name__.csv', 'Sheet.csv', `${'a'.repeat(80)}.csv`])
})

test('without an open project there is no folder for figures', () => {
  const { projects, exports } = makeExports()
  projects.current = null
  assert.throws(() => exports.folder(0), /Open a project first/)
})
