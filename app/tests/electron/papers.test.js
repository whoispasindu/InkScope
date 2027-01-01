import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { AppSettings } from '../../electron/appSettings.js'
import { Papers } from '../../electron/papers.js'

const link = '0123456789ab'
let folder
let paper
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'inkscope-papers-'))
  paper = path.join(folder, 'paper')
  mkdirSync(path.join(paper, 'generated'), { recursive: true })
  mkdirSync(path.join(paper, 'parts'))
  for (const name of ['main.tex', 'parts/one.tex', 'run.exe']) writeFileSync(path.join(paper, name), '')
  writeFileSync(path.join(folder, 'outside.tex'), '')
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

/** Papers with an engine that only records what it is asked. */
function makePapers(answers = {}) {
  const asked = []
  const ask = async (operation, values) => {
    asked.push([operation, values])
    return answers[operation] ?? {}
  }
  const settings = new AppSettings(folder)
  const projects = { current: { id: 'aaaaaaaaaaaa', folder: path.join(folder, 'project') } }
  return { asked, settings, projects, papers: new Papers({ ask, projects, settings }) }
}

test('the folder of the paper comes from the settings of this computer and never from the screen', async () => {
  const { asked, papers, settings } = makePapers()
  await papers.ask('paper', {})
  settings.rememberPaper('aaaaaaaaaaaa', paper)
  await papers.ask('paper', {})
  await assert.rejects(() => papers.ask('paper', { folder: 'C:\\Windows' }), /unknown part/)
  assert.deepEqual(asked, [['paper', { folder: '' }], ['paper', { folder: paper }]])
  assert.equal(new AppSettings(folder).paperFolder('aaaaaaaaaaaa'), paper)
  assert.equal(settings.paperFolder('bbbbbbbbbbbb'), '')
})

test('unknown operations and wrong values never reach the engine', async () => {
  const { asked, papers } = makePapers()
  const bad = [
    ['save_paper_files', { path: 'C:\\' }], ['open_paper_zip', { path: 'x' }], ['link_paper', {}], ['constructor', {}], ['remove_link', { link: '../../x' }], ['paper_picture', { file: '..' }],
    ['link_number', { report: link, result: 'x', name: 'a', decimals: 1.5 }], ['approve_paper', { causes: [], note: '', read: [], figures: [], seen: 'x' }], ['go_back_in_paper', { version: 0 }],
  ]
  for (const [operation, values] of bad) await assert.rejects(() => papers.ask(operation, values), /not allowed/)
  assert.deepEqual(asked, [])
})

test('a folder can be linked only after the user chose it, and is then remembered', async () => {
  const { asked, papers, settings } = makePapers({ look_at_paper: { files: ['main.tex'], mains: [] } })
  await assert.rejects(() => papers.link({ source: 'folder', folder: 0, main: 'main.tex' }), /Choose the folder again/)
  await assert.rejects(() => papers.link({ source: 'folder', folder: 7, main: 'main.tex' }), /Choose the folder again/)
  const found = await papers.lookAt(paper)
  await papers.link({ source: 'folder', folder: found.id, main: 'main.tex' })
  assert.deepEqual(asked.at(-1), ['link_paper', { source: 'folder', main: 'main.tex', folder: paper, zip_name: '' }])
  assert.equal(settings.paperFolder('aaaaaaaaaaaa'), paper)
})

test('a ZIP file is linked with its name and without a folder', async () => {
  const { asked, papers } = makePapers()
  const found = await papers.unpack(path.join(folder, 'My paper.zip'))
  assert.equal(found.folder, 'My paper.zip')
  await papers.link({ source: 'copy', folder: 0, main: 'main.tex' })
  assert.deepEqual(asked.at(-1), ['link_paper', { source: 'copy', main: 'main.tex', folder: '', zip_name: 'My paper.zip' }])
})

test('only text files of the paper and its generated folder can be opened', async () => {
  const { papers, settings } = makePapers({ paper_place: { source: 'folder', main: 'main.tex' } })
  await assert.rejects(() => papers.fileToOpen('main.tex'), /not part of the paper/)
  await assert.rejects(() => makePapers({ paper_place: { source: '', main: '' } }).papers.fileToOpen('main.tex'), /not part of the paper/)
  settings.rememberPaper('aaaaaaaaaaaa', paper)
  assert.equal(path.basename(await papers.fileToOpen('parts/one.tex')), 'one.tex')
  assert.equal(path.basename(await papers.fileToOpen('generated')), 'generated')
  for (const name of ['../outside.tex', 'run.exe', 'parts', '', '..', path.join(folder, 'outside.tex'), null]) await assert.rejects(() => papers.fileToOpen(name), /not part of the paper|not there/)
})
