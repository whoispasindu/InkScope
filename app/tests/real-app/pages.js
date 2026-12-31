/** Puts graphs on a page, saves pages and graphs as files, and saves a sheet as CSV, like a person in the real app. */
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { answerDialog } from './driver.js'
import { chooseMenu, choose, everySize, runSteps, step } from './steps.js'

const folder = mkdtempSync(path.join(tmpdir(), 'inkscope-files-'))
const pageSettled = (page) => page.until('a finished page', () => Boolean(document.querySelector('.page-paper:not(.busy)')))
const graphsOnPage = (page, count) => page.until(`${count} graphs on the page`, (wanted) => document.querySelectorAll('.page-panel canvas').length === wanted && Boolean(document.querySelector('.page-paper:not(.busy)')), count)
const letters = (page) => page.run(() => [...document.querySelectorAll('.page-letters text')].map((item) => item.textContent).join(' '))
const panelNames = (page) => page.run(() => [...document.querySelectorAll('.page-panel')].map((item) => item.getAttribute('aria-label')))
const pane = (page, name) => page.click('.panel .segments button', name)
const undo = (page) => page.press('Ctrl+z')
/** The first figure on a new computer waits for the list of its fonts, which takes long on a Mac. */
const finalFigure = (page) => page.untilWithin(60, 'the final figure', () => Boolean(document.querySelector('.export-picture')?.naturalWidth && !document.querySelector('.export-busy')))
const filesExported = (page, count) => page.untilWithin(60, `${count} exported files`, (wanted) => document.querySelector('.dialog')?.innerText.includes(`${wanted} files exported`), count)
/** Width and height in the head of a PNG file */
const pngSize = (name) => {
  const data = readFileSync(path.join(folder, name))
  return [data.readUInt32BE(16), data.readUInt32BE(20)]
}

step('the gravitational wave opens with its six panels', async (page) => {
  await page.see('Rubber tensile tests')
  await page.click('button', 'First gravitational wave')
  await page.see('gw150914-h1', '.sheet-tabs')
  await page.click('.sidebar button', 'GW150914')
  await graphsOnPage(page, 6)
  await page.see('Fits the paper: 180 × 143 mm, text 8 pt.')
  assert.equal(await letters(page), 'a b c d e f')
  await page.picture('six-panels')
})

step('layout, width, letters and colors change, and undo brings them back', async (page) => {
  await page.click('.page-lay', 'Side by side')
  await graphsOnPage(page, 2)
  await page.see('4 graphs do not fit this layout. They come back if you choose a larger one.')
  await choose(page, 'Page width', '85 mm, one column')
  await page.see('85 × 45 mm', '.status-bar')
  await choose(page, 'Panel letters', '(a), (b), (c)')
  await page.until('letters in brackets', () => document.querySelector('.page-letters')?.textContent === '(a)(b)')
  await choose(page, 'Colors', 'Black and white')
  await pageSettled(page)
  await page.picture('black-and-white')
  for (let i = 0; i < 4; i++) await undo(page)
  await graphsOnPage(page, 6)
  await page.see('180 × 143 mm', '.status-bar')
})

step('a drag swaps two panels, and the settings of a panel stay on the page', async (page) => {
  const from = await page.middleOf('.page-panel', 'Panel a')
  const to = await page.middleOf('.page-panel', 'Panel d')
  await page.mouse('mousePressed', from.x, from.y)
  await page.mouse('mouseMoved', (from.x + to.x) / 2, (from.y + to.y) / 2)
  await page.mouse('mouseMoved', to.x, to.y)
  await page.until('the panel under the mouse', () => Boolean(document.querySelector('.page-panel.drop')))
  await page.mouse('mouseReleased', to.x, to.y)
  await page.until('the swapped panels', () => document.querySelector('.page-panel').getAttribute('aria-label') === 'Panel a, L1 calculated')
  assert.equal((await panelNames(page))[3], 'Panel d, H1 observed')
  await pageSettled(page)
  await page.click('.panel [role=switch]', 'Grid lines in this panel')
  await page.see('Undo all changes in this panel', '.panel')
  await page.click('.panel button', 'Undo all changes in this panel')
  await page.until('the panel as its graph', () => ![...document.querySelectorAll('.panel button')].some((item) => item.innerText === 'Undo all changes in this panel'))
  await undo(page)
  await undo(page)
  await undo(page)
  await page.until('the old order', () => document.querySelector('.page-panel').getAttribute('aria-label') === 'Panel a, H1 observed')
})

step('a click on a point shows its row, and a panel can become empty and full again', async (page) => {
  await page.click('.page-panel', 'Panel e')
  await pane(page, 'Plot')
  await page.see('Residual', '.plot-curve-btn')
  await pane(page, 'Axes')
  await page.picture('axes-of-a-panel')
  await chooseMenu(page, 'Panel', 'Take off this page')
  await graphsOnPage(page, 5)
  await page.see('Panel e is empty. Add a graph, or choose a layout with fewer panels.')
  await page.click('.page-panel', 'Panel e, empty')
  await page.picture('add-a-graph')
  await page.click('.page-add-menu [role=menuitem]', 'H1 residual')
  await graphsOnPage(page, 6)
})

step('a style is saved for every project', async (page) => {
  await pane(page, 'Page')
  await choose(page, 'Text size', '7 pt')
  await page.click('.panel button', 'Save as my style')
  await page.fillIn('.page-save-field input', 'Journal')
  await page.press('Enter')
  await page.see('Saved. You can use “Journal” in every project.')
  await page.click('.panel button', 'Saved style: Journal')
  await page.click('.panel [role=menuitemradio]', 'InkScope')
  await page.see('text 8 pt.', '.check-bar')
  assert.match(await page.run(() => document.querySelector('.page-caption').value), /^GW150914. \(a\) H1 observed: H1 observed./)
})

step('every window size of the page', everySize)

step('an 85 mm figure at 600 dpi is exactly 2,008 pixels wide', async (page) => {
  await page.resize(1440, 900)
  await page.click('button.main', 'Export')
  await finalFigure(page)
  // Windows and Mac always have Arial. Linux often does not, and then the app must say so.
  const right = ['Ready. GW150914 is 180 × 143 mm, with 8 pt text.', ...(process.platform === 'linux' ? ['Arial is not on this computer, so the file uses'] : [])]
  await page.until('the check of the figure', (texts) => texts.some((text) => document.body.innerText.includes(text)), right)
  await page.picture('export')
  answerDialog(folder)
  await page.click('.sidebar button', 'Change folder')
  await page.click('[role=menuitemradio], [role=menuitem]', 'Choose a folder…')
  await page.see(path.basename(folder), '.export-save-in')
  for (const kind of ['SVG', 'PNG', 'TIFF']) await page.click('.panel [role=checkbox]', kind)
  await page.click('.panel [role=switch]', 'Save the numbers as CSV')
  await pane(page, 'Figure')
  await choose(page, 'Width', '85 mm, one column')
  await finalFigure(page)
  await page.see('2,008 × 3,378', '.export-files-table')
  await page.click('button.main:not(:disabled)', 'Export 5 files')
  await filesExported(page, 5)
  await page.click('.dialog button.main', 'Done')
  assert.deepEqual(readdirSync(folder).sort(), ['GW150914.pdf', 'GW150914.png', 'GW150914.svg', 'GW150914.tiff', 'GW150914_data.csv'])
  assert.deepEqual(pngSize('GW150914.png'), [2008, 3378])
  await page.see('Already there', '.export-files-table')
})

step('old files are never replaced without asking', async (page) => {
  await page.click('button.main', 'Export 5 files')
  await page.see('Replace the old file?', '.dialog')
  await page.picture('old-files')
  await page.click('.dialog button.main', 'Keep both')
  await filesExported(page, 5)
  await page.click('.dialog button.main', 'Done')
  assert.equal(readdirSync(folder).length, 10)
})

step('a wrong file name stops the export', async (page) => {
  await pane(page, 'Files')
  await page.fillIn('.panel input[aria-label="File name"]', 'a/b')
  await page.see('File names cannot contain /', '.panel')
  await page.until('no export', () => document.querySelector('.action-bar button.main').disabled)
  await page.fillIn('.panel input[aria-label="File name"]', 'Figure 1')
  await page.see('Figure 1.png', '.export-files-table')
})

step('every window size of the export', everySize)

step('a sheet is saved as CSV', async (page) => {
  await page.resize(1440, 900)
  await page.press('Escape')
  await page.click('.page-tabs button', 'Worksheet')
  answerDialog(path.join(folder, 'sheet.csv'))
  await chooseMenu(page, 'File', 'Save this sheet as CSV')
  await page.see('Saved 3,441 rows in “sheet.csv”.')
  assert.equal(readFileSync(path.join(folder, 'sheet.csv'), 'utf8').trim().split(/\r?\n/).length, 3442)
})

runSteps()
