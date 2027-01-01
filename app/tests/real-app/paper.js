/** Links numbers and a graph to a LaTeX paper in the real app like a person: the story of Phase 9 in Plan.md. */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { answerDialog, catchCopies } from './driver.js'
import { makeZip } from './makeZip.js'
import { cellIs, cellPoint, choose, chooseMenu, everySize, fixtures, importFile, runSteps, seeIn, step } from './steps.js'

const folder = mkdtempSync(path.join(tmpdir(), 'inkscope-paper-'))
cpSync(path.join(fixtures, 'paper'), folder, { recursive: true })
const inFolder = (name) => path.join(folder, name)
const read = (name) => readFileSync(inFolder(name), 'utf8')
const numbers = () => read('generated/results.tex')
const view = (page, name) => page.click('.paper-views button', name)
const toast = (page, text) => page.see(text, '.toast')
const linkNumber = async (page, result, name) => {
  await page.see('Link a number or graph', '.dialog')
  await page.click('.paper-results button', result)
  await page.fillIn('.dialog input.mono', name)
  await page.see(`\\${name}{}`, '.dialog .hint')
  await page.click('.dialog button.main', 'Link this number')
  await page.until('the closed window', () => !document.querySelector('.dialog'))
}
const setCell = async (page, row, column, text) => {
  await page.click('.page-tabs button', 'Worksheet')
  await page.click(...cellPoint(row, column))
  await page.press('F2')
  await page.fillIn('.sheet-input', text)
  await page.press('Enter')
  await cellIs(page, row, column, text)
}
const pictures = (page, count) => page.until(`${count} pictures`, (wanted) => [...document.querySelectorAll('img.paper-picture')].filter((image) => image.naturalWidth).length === wanted, count)

step('from a report to a new paper', async (page) => {
  await page.see('Rubber tensile tests')
  await importFile(page, 'batches.csv')
  await cellIs(page, 4, 2, '16')
  await chooseMenu(page, 'Analysis', 'Descriptive statistics')
  await choose(page, 'Group by', 'A(L) · batch')
  await seeIn(page, 'Statistics', '13.00')
  await page.click('.report-toolbar button', 'Use results')
  await page.click('[role=menuitem]', 'Link a number to the paper')
  await page.see('Link your paper')
  await page.picture('start')
  answerDialog(folder)
  await page.click('.paper-ways button', 'Choose a folder')
  await page.see('already loads the linked numbers', '.dialog')
  await page.picture('found')
  await page.click('.dialog button.main', 'Link this paper')
  await page.picture('first-number')
  await linkNumber(page, 'Mean, A', 'meanA')
  await seeIn(page, 'Linked numbers', '\\meanA')
  assert.match(numbers(), /\\newcommand\{\\meanA\}\{13\.0/)
})

step('a p value and a graph', async (page) => {
  await chooseMenu(page, 'Manuscript', 'Link a number or graph')
  await linkNumber(page, 'Mean, B', 'meanB')
  await page.click('.page-tabs button', 'Analysis')
  await chooseMenu(page, 'Analysis', 'Compare groups')
  await choose(page, 'Groups', 'A(L) · batch')
  await page.click('.test-card button[aria-label="Use Welch’s t-test"]')
  await seeIn(page, 'Result', 'p = 0.0')
  await page.click('.report-toolbar button', 'Use results')
  await page.click('[role=menuitem]', 'Link a number to the paper')
  await linkNumber(page, 'p', 'pAB')
  await page.click('.page-tabs button', 'Graph')
  await page.click('.graph-kinds button', 'Box plot')
  await page.click('button.main', 'Create graph')
  await page.until('the saved graph', () => Boolean(document.querySelector('.stage-buttons')))
  await page.picture('graph')
  await chooseMenu(page, 'Graph', 'Link to the paper')
  await pictures(page, 1)
  await page.see('\\includegraphics{generated/figures/', '.paper-code')
  await page.picture('link-graph')
  const copied = catchCopies()
  await page.click('.dialog button.main', 'Link and copy the text')
  await toast(page, 'the text is copied')
  // The author pastes the text. Here the paper of the test has the figure already, with another name.
  const name = /figures\/(.+)\.pdf/.exec(copied.text)[1]
  writeFileSync(inFolder('sections/results.tex'), read('sections/results.tex').replace('figures/strength', `figures/${name}`))
  assert.ok(existsSync(inFolder(`generated/figures/${name}.pdf`)))
  await page.click('.report-toolbar button', 'Read the paper again')
  await seeIn(page, 'Linked graphs', 'sections/results.tex, line 7')
  await seeIn(page, 'Where \\meanA is used', 'The mean strength of batch A was 13.0 MPa.')
  await page.picture('links')
})

step('16 becomes 20: the review shows 14.0 and the paper keeps 13.0', async (page) => {
  await setCell(page, 4, 2, '20')
  await page.click('button', 'Review changes')
  await seeIn(page, 'Numbers that change', '13.0 14.0 +1.0')
  await seeIn(page, 'What changed in your data', '16 20')
  await pictures(page, 2)
  await page.see('Read 2 sentences again first', '.paper-approve')
  await page.picture('review')
  assert.match(numbers(), /\\newcommand\{\\meanA\}\{13\.0/)
  await page.click('.paper-approve button', 'Later')
  await seeIn(page, 'Linked numbers', '13.0 14.0')
  await page.picture('waiting')
})

step('an approval puts it into the sentence, the table and the caption, also if they were reworded', async (page) => {
  writeFileSync(inFolder('sections/results.tex'), read('sections/results.tex').replace('The mean strength of batch A was', 'On average, batch A reached'))
  const text = read('sections/results.tex')
  await view(page, 'Review changes')
  await page.click('.report-toolbar button', 'Read the paper again')
  await seeIn(page, 'Text that changes', 'On average, batch A reached 13.0 14.0 MPa.')
  await page.click('.paper-read:nth-of-type(1) button', 'I read line')
  await page.see('Read one sentence again first', '.paper-approve')
  await page.click('.paper-read:nth-of-type(2) button', 'I read line')
  await page.fillIn('.panel input', 'Typing error in the fourth value')
  await page.see('will change', '.paper-approve')
  await page.picture('ready')
  await page.click('.side-leaf', 'Figures that change')
  await page.picture('figures')
  await page.click('.paper-approve button.main', 'Approve for the paper')
  await toast(page, 'is in the paper now')
  assert.match(numbers(), /\\newcommand\{\\meanA\}\{14\.0/)
  assert.equal(read('sections/results.tex'), text)
  await seeIn(page, 'Where \\meanA is used', 'On average, batch A reached 14.0 MPa.')
  await page.picture('approved')
})

step('a file that was changed by hand is never lost', async (page) => {
  const ours = numbers()
  writeFileSync(inFolder('generated/results.tex'), ours.replace('{14.0', '{14.9'))
  await page.click('.report-toolbar button', 'Read the paper again')
  await page.see('was changed outside InkScope', '.report-warning')
  await page.click('.report-warning button', 'Compare and decide')
  await page.see('14.9', '.dialog')
  await page.picture('by-hand')
  await page.click('.dialog button.main', 'Continue')
  await toast(page, 'results-changed')
  assert.equal(numbers(), ours)
  assert.ok(readdirSync(inFolder('generated')).some((name) => name.startsWith('results-changed')))
})

step('going back restores 13.0', async (page) => {
  await view(page, 'Versions')
  await page.until('the older versions', () => document.querySelectorAll('.paper-versions button').length >= 2)
  await page.click('.paper-versions button:nth-child(2)')
  await page.picture('versions')
  await page.click('.paper-back button', 'Go back')
  await page.see('Go back to version', '.dialog')
  await page.picture('go-back')
  await page.click('.dialog button.main', 'Go back')
  await toast(page, 'again. Compile the paper')
  assert.match(numbers(), /\\newcommand\{\\meanA\}\{13\.0/)
  await page.see('Back to version', '.paper-versions')
})

step('the same with Overleaf: a folder to upload, and a newer ZIP file', async (page) => {
  const out = mkdtempSync(path.join(tmpdir(), 'inkscope-overleaf-'))
  answerDialog(out)
  await page.click('.report-toolbar button', 'Save for Overleaf')
  await page.picture('overleaf')
  await page.click('.dialog button', 'Save the folder')
  await toast(page, 'is saved in')
  assert.match(readFileSync(path.join(out, 'generated/results.tex'), 'utf8'), /\\meanA\}\{13\.0/)
  const zip = (words) => {
    const file = path.join(out, 'My paper.zip')
    writeFileSync(file, makeZip({ 'main.tex': read('main.tex'), 'sections/results.tex': read('sections/results.tex').replace('On average, batch A reached', words) }))
    return file
  }
  answerDialog(zip('We measured'))
  await page.click('.dialog button', 'Open a newer ZIP')
  await page.see('copied into this project', '.dialog')
  await page.click('.dialog button.main', 'Link this paper')
  await view(page, 'Linked numbers')
  await seeIn(page, 'Where \\meanA is used', 'We measured 13.0 MPa.')
  answerDialog(zip('We found'))
  await page.click('.report-toolbar button', 'Save for Overleaf')
  await page.click('.dialog button', 'Open a newer ZIP')
  await toast(page, '1 file changed')
  await seeIn(page, 'Where \\meanA is used', 'We found 13.0 MPa.')
  await page.picture('zip')
})

step('every view in every size, in light and in dark', async (page) => {
  for (const name of ['Linked numbers', 'Review changes', 'Versions']) {
    await view(page, name)
    await everySize(page)
  }
})

step('unlinking keeps the files and the versions', async (page) => {
  await page.resize(1440, 900)
  await chooseMenu(page, 'Manuscript', 'Unlink this paper')
  await page.picture('unlink')
  await page.click('.dialog button.main', 'Unlink')
  await page.see('Link your paper')
  assert.ok(numbers())
})

runSteps()
