import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { AppSettings } from '../../electron/appSettings.js'
import { ChosenFiles } from '../../electron/chosenFiles.js'
import { Library } from '../../electron/library.js'
import { checkLibraryRequest, doiAddress } from '../../electron/libraryRequests.js'

const item = '0123456789ab'
const stamp = 'a'.repeat(64)
const form = { kind: 'article', title: 'T', authors: '', place: '', year: '', volume: '', number: '', pages: '', doi: '', key: '', abstract: '' }
let folder
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'inkscope-library-'))
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

/** A library with an engine that only records what it is asked */
function makeLibrary() {
  const asked = []
  const ask = async (operation, values) => {
    asked.push([operation, values])
    return { items: 2 }
  }
  const settings = new AppSettings(folder)
  const files = new ChosenFiles()
  const projects = { current: { id: 'aaaaaaaaaaaa', name: 'Gels' } }
  return { asked, files, settings, projects, library: new Library({ ask, files, projects, settings, papers: { folder: 'paper folder' } }) }
}

test('the folder of the paper and the path of a file come from the app', async () => {
  const { asked, files, library } = makeLibrary()
  const bib = path.join(folder, 'My Library.bib')
  writeFileSync(bib, '')
  const [chosen] = await files.add([bib])
  await library.ask('library', {})
  await library.ask('review_import', { file: chosen.id })
  assert.deepEqual(asked, [['library', { folder: 'paper folder' }], ['review_import', { path: bib, folder: 'paper folder' }]])
  await assert.rejects(() => library.ask('review_import', { file: '00000000-0000-0000-0000-000000000000' }), /Choose this file again/)
})

test('an imported file is remembered on this computer and can be read again after a new start', async () => {
  const { files, library, settings } = makeLibrary()
  const bib = path.join(folder, 'My Library.bib')
  writeFileSync(bib, 'x')
  const [chosen] = await files.add([bib])
  assert.equal(await library.lastFile('My Library.bib'), null)
  await library.ask('import_references', { file: chosen.id, stamp, ways: { 3: 'mine' }, left_out: [`gone-${item}`], collection: '', with_tags: true })
  assert.equal(new AppSettings(folder).referenceFile('aaaaaaaaaaaa', 'My Library.bib'), bib)
  assert.equal(settings.referenceFile('bbbbbbbbbbbb', 'My Library.bib'), '')
  const again = makeLibrary().library
  assert.equal((await again.lastFile('My Library.bib')).name, 'My Library.bib')
  assert.equal(await again.lastFile(bib), null)
  rmSync(bib)
  assert.equal(await again.lastFile('My Library.bib'), null)
})

test('wrong requests never reach the engine', async () => {
  const { asked, library } = makeLibrary()
  const bad = [
    ['save_references', { items: [item], path: 'C:\\x.bib' }], ['constructor', {}], ['undo', {}], ['library', { folder: 'C:\\' }], ['review_import', { path: 'C:\\x.bib' }], ['review_import', { file: '../x' }],
    ['library_item', { item: '../x' }], ['save_item', { item: '', form: { ...form, file: 'x' }, collection: '' }], ['save_item', { item: '', form: { ...form, kind: 'x' }, collection: '' }],
    ['change_items', { items: [], what: 'trash', value: '' }], ['change_items', { items: [item], what: 'delete', value: '' }], ['cite_items', { items: [item], file: 'main.tex', at: -1 }],
    ['remove_citation', { file: 'main.tex', at: 1, stamp: 'x' }], ['import_references', { file: item, stamp, ways: {}, left_out: [], collection: '', with_tags: true }],
  ]
  for (const [operation, values] of bad) await assert.rejects(() => library.ask(operation, values), /not allowed/, operation)
  assert.deepEqual(asked, [])
})

test('good requests keep their values', () => {
  const good = [
    ['check_item', { item: '', form }], ['change_items', { items: [item], what: 'note', value: 'Mine' }], ['citation_edit', { file: 'main.tex', text: 'x', at: 1, items: [], remove: 'Sun2012' }],
    ['change_citation', { file: 'a/b.tex', at: 5, stamp, item }], ['keep_entry', { file: 'refs.bib', at: 0, key: 'Gong2010' }], ['save_collection', { collection: '', name: 'Gels' }],
  ]
  for (const [operation, values] of good) assert.deepEqual(checkLibraryRequest(operation, values), values)
})

test('items are saved as a .bib file, and no other file is replaced without a question', async () => {
  const { asked, library } = makeLibrary()
  const wanted = []
  const choose = (name) => async (suggested) => (wanted.push(suggested), name && path.join(folder, name))
  assert.equal(await library.save({ items: [item] }, choose('')), null)
  assert.deepEqual(await library.save({ items: [item] }, choose('mine')), { items: 2, file: 'mine.bib' })
  assert.deepEqual([wanted, asked], [['Gels.bib', 'Gels.bib'], [['save_references', { items: [item], path: path.join(folder, 'mine.bib') }]]])
  writeFileSync(path.join(folder, 'old.bib'), '')
  await assert.rejects(() => library.save({ items: [item] }, choose('old')), /already a file/)
})

test('only the page of a DOI can be opened', () => {
  assert.equal(doiAddress('10.1038/nature11409'), 'https://doi.org/10.1038/nature11409')
  assert.equal(doiAddress('10.1016/s0142-9612(03)00340-5?a=1#x'), 'https://doi.org/10.1016/s0142-9612(03)00340-5%3Fa%3D1%23x')
  for (const bad of ['', 'https://evil.example', '10.1038', '10.1038/a b', '10.1038/a\nb', 5, '//evil.example/10.1038/x']) assert.throws(() => doiAddress(bad), /not complete/)
})
