/** References in the real app: the story of Phase 11 in Plan.md. */
import { BrowserWindow } from 'electron'
import assert from 'node:assert/strict'
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { answerDialog } from './driver.js'
import { compiled, file, newPaper, read, saved, typeAt } from './paperSteps.js'
import { chooseMenu, everySize, fixtures, runSteps, step } from './steps.js'

const KEY = 'sun_highly_2012'
const closed = (page) => page.until('the closed window', () => !document.querySelector('.dialog'))
const openTab = (page, name) => page.click('.page-tabs button', name)
const count = (text, words) => text.split(words).length - 1
/** The .bib file that the test changes, as Zotero would */
let bib = ''

const citeHere = async (page, words) => {
  await page.click('.write-format button', 'Cite from your library')
  await page.fillIn('.cite-search input', words)
  await page.until('one item', () => document.querySelectorAll('.cite-row').length === 1)
}

step('a new paper with a PDF beside the text', newPaper)

step('a .bib file is shown before anything is imported', async (page, window) => {
  bib = path.join(path.dirname(window.webContents.session.getStoragePath()), 'My Library.bib')
  copyFileSync(path.join(fixtures, 'library/My Library.bib'), bib)
  await openTab(page, 'Library')
  await page.see('No items here')
  await page.picture('empty')
  answerDialog(bib)
  await chooseMenu(page, 'File', 'Import references')
  await page.see('Nothing is imported before you press the button.', '.dialog')
  await page.see('Ogden', '.dialog')
  await page.picture('review')
  await page.click('.dialog button.main', 'Import')
  await closed(page)
  await page.see('Highly stretchable and tough hydrogels')
  await page.picture('library')
})

step('cite one work in two places', async (page) => {
  await openTab(page, 'Manuscript')
  await typeAt(page, 'Write here what you found.', ' Gels are tough ')
  await citeHere(page, 'suo 2012')
  await page.picture('cite-panel')
  await page.press('Enter')
  await saved(page, 'main.tex', `Gels are tough \\cite{${KEY}}`)
  assert.equal(count(read('refs.bib'), `{${KEY},`), 1)
  await typeAt(page, 'Write here what it means.', ' As before ')
  await citeHere(page, 'suo 2012')
  await page.click('.cite-row')
  await page.click('.cite-foot button', 'Cite')
  await saved(page, 'main.tex', `As before \\cite{${KEY}}`)
  assert.equal(count(read('refs.bib'), `{${KEY},`), 1)
  await page.see('of 2', '.write-citation')
  await compiled(page)
  await page.picture('cited')
})

step('suggestions after \\cite{ come from the library', async (page) => {
  await page.type(' and \\cite{tre')
  await page.see('Treloar1975', '.cm-tooltip-autocomplete')
  await new Promise((done) => setTimeout(done, 100)) // A list that just opened takes no key.
  await page.picture('suggestions')
  await page.press('Tab')
  await saved(page, 'main.tex', '\\cite{Treloar1975}')
  await saved(page, 'refs.bib', '{Treloar1975,')
  await compiled(page)
})

step('take one citation away and keep the other', async (page) => {
  await openTab(page, 'Library')
  await page.click('[role=row]', 'Highly stretchable')
  await page.see('2 places', '.library-details')
  await page.picture('details')
  await page.click('.library-details button', 'Remove')
  await page.see('Remove this one citation?', '.dialog')
  await page.picture('remove')
  await page.click('.dialog button.main', 'Remove it here')
  await closed(page)
  await page.until('one place', () => !document.querySelector('.library-details').innerText.includes('2 places'))
  assert.equal(count(read('main.tex'), `\\cite{${KEY}}`), 1)
  assert.equal(count(read('refs.bib'), `{${KEY},`), 1)
  await page.click('.action-bar button', 'Undo')
  await page.see('2 places', '.library-details')
  assert.equal(count(read('main.tex'), `\\cite{${KEY}}`), 2)
  await page.click('.action-bar button', 'Redo')
  await page.until('one place again', () => !document.querySelector('.library-details').innerText.includes('2 places'))
  assert.equal(count(read('main.tex'), `\\cite{${KEY}}`), 1)
})

step('a second import changes no cited key', async (page) => {
  const newer = readFileSync(bib, 'utf8').replace(`{${KEY},`, '{sunHighlyStretchable2012,').replace('{489}', '{490}')
  writeFileSync(bib, `${newer}\n@article{New2026,\n\ttitle = {A new work},\n\tauthor = {New, Ann},\n\tyear = {2026},\n}\n`)
  const before = read('main.tex')
  await page.click('button', 'Import references')
  await page.click('[role=menuitem]', 'again')
  await page.see('No key changes.', '.dialog')
  await page.picture('again')
  await page.click('.dialog button.main', 'Update')
  await closed(page)
  await page.see('A new work')
  assert.equal(read('main.tex'), before)
  assert.equal(count(read('refs.bib'), `{${KEY},`), 1)
  assert.ok(!read('refs.bib').includes('sunHighlyStretchable2012'))
})

step('a new item, with its key made by InkScope', async (page) => {
  await page.click('button', 'New item')
  const field = (name) => page.run((words) => [...document.querySelectorAll('.dialog label.field')].findIndex((label) => label.innerText.startsWith(words)) + 1, name)
  for (const [name, text] of [['Title', 'Elasticity of soft gels'], ['Authors', 'Lake, Anna'], ['Year', '2024']]) await page.fillIn(`.dialog label.field:nth-of-type(${await field(name)}) input`, text)
  await page.until('the key', () => [...document.querySelectorAll('.dialog input')].some((field) => field.placeholder === 'Lake2024'))
  await page.picture('form')
  await page.click('.dialog button.main', 'Add')
  await closed(page)
  await page.see('Lake2024')
})

step('a wrong key is found, and one click repairs it', async (page) => {
  await openTab(page, 'Manuscript')
  await typeAt(page, 'Write here what you did.', ' See \\cite{Treloar1957}.')
  await saved(page, 'main.tex', 'Treloar1957')
  await openTab(page, 'Library')
  await page.click('button', 'Show them')
  await page.see('Did you mean Treloar1975')
  await page.picture('repair')
  await page.click('button', 'Change it to Treloar1975')
  await saved(page, 'main.tex', 'See \\cite{Treloar1975}.')
  await page.see('All citations are in order')
  await openTab(page, 'Manuscript')
  await compiled(page)
})

step('every size, in light and in dark', async (page) => {
  await openTab(page, 'Library')
  await page.click('.sidebar button', 'My library')
  await page.click('[role=row]', 'Highly stretchable')
  await everySize(page)
})

step('a private note is saved with every word, also when the window closes', async (page, window) => {
  const keepsRunning = new BrowserWindow({ show: false }) // Without a window, the app would end before the check.
  const note = 'textarea[aria-label="Private notes"]'
  const isIn = (folder, words) => readdirSync(folder, { recursive: true, withFileTypes: true }).some((one) => one.name.endsWith('.json') && readFileSync(path.join(one.parentPath, one.name), 'utf8').includes(words))
  await page.resize(1440, 900)
  await page.click('[role=row]', 'Hydrogels for soft machines')
  await page.click(note)
  await page.type('Read chapter two')
  await page.click('.library-search input') // Here the note is saved, and the next words come before the answer.
  await page.click(note)
  await page.press('Ctrl+End')
  await page.type(' and three')
  await page.picture('note')
  const closedWindow = new Promise((done) => window.once('closed', done))
  window.close()
  await closedWindow
  const isSaved = () => isIn(path.resolve(file('main.tex'), '../../..'), 'Read chapter two and three')
  for (let tries = 0; tries < 200 && !isSaved(); tries++) await new Promise((done) => setTimeout(done, 50)) // The engine writes the project a few seconds after the last change.
  assert.ok(isSaved())
  assert.ok(!read('main.tex').includes('Read chapter') && !read('refs.bib').includes('Read chapter'))
  keepsRunning.destroy()
})

runSteps()
