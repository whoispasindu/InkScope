/** The check before a submission in the real app: five problems, their repair, and a ZIP that makes its own PDF. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { answerDialog } from './driver.js'
import { linkNumber, setCell } from './paperSteps.js'
import { cellIs, choose, chooseMenu, everySize, fixtures, importFile, runSteps, seeIn, step } from './steps.js'

const PATIENCE = 60 // Seconds for two compiles on a busy computer
const folder = mkdtempSync(path.join(tmpdir(), 'inkscope-submission-'))
const paper = path.join(folder, 'paper')
cpSync(path.join(fixtures, 'paper'), paper, { recursive: true })
const read = (name) => readFileSync(path.join(paper, name), 'utf8')
const write = (name, text) => writeFileSync(path.join(paper, name), text)
const head = (page, text) => page.untilWithin(PATIENCE, `“${text}” at the top`, (wanted) => document.querySelector('.submit-head h2')?.innerText.includes(wanted), text)
const press = (page, text) => page.click('.submit button:not(:disabled)', text)
const comeBack = (page) => page.run(() => window.dispatchEvent(new Event('focus')))

/** A small gray picture */
function makePng() {
  const part = (name, data) => {
    const body = Buffer.concat([Buffer.from(name), data])
    const around = [Buffer.alloc(4), Buffer.alloc(4)]
    around[0].writeUInt32BE(data.length)
    around[1].writeUInt32BE(crc32(body))
    return Buffer.concat([around[0], body, around[1]])
  }
  const size = Buffer.from([0, 0, 0, 8, 0, 0, 0, 8, 8, 0, 0, 0, 0])
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), part('IHDR', size), part('IDAT', deflateSync(Buffer.alloc(72, 150).map((value, at) => (at % 9 ? value : 0)))), part('IEND', Buffer.alloc(0))])
}

const far = path.join(folder, 'setup.png').replaceAll('\\', '/')
writeFileSync(far, makePng())
mkdirSync(path.join(paper, 'notes'))
write('notes/old-introduction.tex', 'Old words.')
write('main.tex', read('main.tex').replace(' (\\meanB{} and \\meanA{} MPa)', '').replace('\\end{document}', `\\includegraphics{${far}}\n\\bibliographystyle{plain}\n\\bibliography{refs}\n\\end{document}`))
write('sections/results.tex', '\\section{Results}\n% Kim: is this too strong?\nThe mean strength of batch A was \\meanA{} MPa \\cite{Sun2021}.\n')
write('refs.bib', '@article{Sun2012,\n  author = {Sun, Jeong-Yun},\n  title = {Highly stretchable and tough hydrogels},\n  journal = {Nature},\n  year = {2012},\n  file = {C:/Users/ana/Zotero/storage/Sun2012.pdf},\n  annote = {Ask Kim if figure 3 is good enough}\n}\n')

step('a linked paper with five problems', async (page) => {
  await page.see('Rubber tensile tests')
  await importFile(page, 'batches.csv')
  await cellIs(page, 4, 2, '16')
  await chooseMenu(page, 'Analysis', 'Descriptive statistics')
  await choose(page, 'Group by', 'A(L) · batch')
  await seeIn(page, 'Statistics', '13.00')
  await page.click('.report-toolbar button', 'Use results')
  await page.click('[role=menuitem]', 'Link a number to the paper')
  answerDialog(paper)
  await page.click('.paper-ways button', 'Choose a folder')
  await page.click('.dialog button.main', 'Link this paper')
  await linkNumber(page, 'Mean, A', 'meanA')
  await setCell(page, 4, 2, '16', '20')
  await page.click('.page-tabs button', 'Manuscript')
  await page.click('.paper-views button', 'Submission')
  await head(page, 'Check the paper before you send it')
  await page.see('notes/old-introduction.tex', '.submit-panel')
  await page.picture('new')
})

step('the check finds them and compiles nothing', async (page) => {
  await press(page, 'Check the paper')
  await head(page, 'Not ready: 4 problems and 1 question')
  for (const words of ['A picture is outside the folder of the paper', '1 number is older than your data', 'Sun2021 is not in refs.bib', 'refs.bib shows a private note and a folder of your computer', 'The journal can read 1 comment']) await page.see(words, '.submit-checks')
  await page.until('the old and the new number', () => /13\.0.*14\.0/s.test(document.querySelector('.submit-pairs')?.innerText))
  await page.see('outside the folder', '.submit-panel')
  await page.see('5 points left', '.status-bar')
  assert.equal(await page.run(() => [...document.querySelectorAll('.submit-head button')].find((one) => one.innerText.includes('Save')).disabled), true)
  await page.run(() => document.querySelector('.submit-checks li:nth-child(4)').scrollIntoView())
  await page.picture('lower')
  await everySize(page)
  await page.resize(1440, 900)
  await page.run(() => window.inkscope.setAppearance('light'))
})

step('each button repairs its problem, and the list gets shorter by itself', async (page) => {
  await press(page, 'Copy it into the paper')
  await page.see('The picture is in the paper now, as figures/setup.png', '.toast')
  assert.ok(read('main.tex').includes('\\includegraphics{figures/setup.png}') && existsSync(path.join(paper, 'figures/setup.png')))
  await head(page, 'Not ready: 3 problems and 1 question')
  await press(page, 'Leave them out of the ZIP')
  await head(page, 'Not ready: 2 problems and 1 question')
  await press(page, 'Leave them out of the ZIP')
  await head(page, 'Not ready: 2 problems')
  await page.see('Comments stay out of the ZIP.', '.submit-checks')
  assert.ok(read('refs.bib').includes('Ask Kim') && read('sections/results.tex').includes('% Kim')) // The files of the author stay as they are.
  await press(page, 'Review changes')
  await page.click('.paper-approve button:not(:disabled)', 'Approve for the paper')
  await page.see('is in the paper now.', '.toast')
  await page.click('.paper-views button', 'Submission')
  await head(page, 'Not ready: 1 problem')
  await press(page, 'Repair it in the Library')
  await page.see('Sun2021', '.repair-place, .project-main')
  await page.picture('library')
  write('sections/results.tex', read('sections/results.tex').replace('Sun2021', 'Sun2012'))
  await comeBack(page)
  await page.click('.page-tabs button', 'Manuscript')
  await head(page, 'All problems are repaired')
  await page.picture('repaired')
})

const target = path.join(folder, 'Strength.zip')
step('the new ZIP makes its PDF, and exactly this ZIP is saved', async (page) => {
  await press(page, 'Check again')
  await page.until('the last check', () => document.querySelectorAll('.submit-checks .submit-good').length === 5)
  await page.picture('compiling')
  await head(page, 'The ZIP is ready')
  await page.see('1 page, no errors.', '.submit-checks')
  await page.see('the finished reference list', '.submit-panel')
  await page.picture('ready')
  await press(page, 'See its PDF')
  await page.untilWithin(PATIENCE, 'the page', () => Boolean(document.querySelector('.submit-pdf canvas')))
  await page.see('Page 1 of 1', '.dialog')
  await page.picture('pdf')
  await page.click('.dialog button.main', 'Close')
  answerDialog()
  await press(page, 'Save the ZIP')
  assert.ok(!existsSync(target))
  answerDialog(target)
  await press(page, 'Save the ZIP')
  await page.see('Saved as Strength.zip', '.toast')
  const zip = readFileSync(target)
  const shown = await page.run(() => document.querySelector('.submit-facts .mono').innerText.replaceAll(' ', ''))
  assert.equal(createHash('sha256').update(zip).digest('hex'), shown)
  for (const name of ['main.tex', 'main.bbl', 'refs.bib', 'generated/results.tex', 'figures/setup.png', 'sections/results.tex']) assert.ok(zip.includes(name), name)
  for (const name of ['old-introduction', 'submission.json', 'setup.png.part']) assert.ok(!zip.includes(name), name)
})

step('a change makes the ZIP old, and the app shows what is different', async (page) => {
  write('sections/results.tex', read('sections/results.tex').replace('was \\meanA', 'reached \\meanA'))
  await comeBack(page)
  await head(page, 'This ZIP was ready at')
  await page.see('sections/results.tex changed at', '.submit-note')
  await page.picture('old')
  await press(page, 'Show the change')
  await page.see('batch A reached', '.dialog')
  await page.picture('change')
  await page.click('.dialog button.main', 'Close')
  await press(page, 'Check again')
  await page.click('.submit-head button', 'Stop')
  await head(page, 'This ZIP was ready at')
})

step('a package that is not here is no mistake of the paper', async (page) => {
  write('main.tex', read('main.tex').replace('\\usepackage{graphicx}', '\\usepackage{graphicx}\n\\usepackage{tikz-feynman}'))
  await comeBack(page)
  await page.see('main.tex changed at', '.submit-note')
  await press(page, 'Check again')
  await head(page, 'Not compiled yet')
  await page.see('The package tikz-feynman is missing', '.submit-checks')
  await page.see('main.tex, line 3', '.submit-checks')
  await page.picture('raw')
  await press(page, 'Download the package')
  await page.see('Download the package tikz-feynman?', '.dialog')
  await page.click('.dialog button', 'Not now')
  await press(page, 'Save it anyway')
  await page.see(', not compiled.zip', '.dialog')
  await page.picture('raw-question')
  answerDialog(path.join(folder, 'raw.zip'))
  await page.click('.dialog button.main', 'Save it anyway')
  await page.see('Saved as raw.zip', '.toast')
  assert.ok(existsSync(path.join(folder, 'raw.zip')))
})

runSteps()
