/** Writes a LaTeX paper in the real app like a person: the story of Phase 10 in Plan.md. */
import { app, BrowserWindow, dialog } from 'electron'
import assert from 'node:assert/strict'
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { cellIs, choose, chooseMenu, everySize, importFile, runSteps, seeIn, step } from './steps.js'

/** Seconds for a PDF on a busy computer */
const PDF_PATIENCE = 60
const file = (name) => globSync(path.join(app.getPath('home'), `**/${name}`).replaceAll('\\', '/'))[0]
const read = (name) => readFileSync(file(name), 'utf8')
/** Waits until the last change is compiled, and says if it worked. A compile starts 1.1 seconds after the last key. */
const compiled = async (page, worked = true) => {
  await page.run(() => void (window.restsSince = 0))
  await page.untilWithin(PDF_PATIENCE, 'the end of the compile', () => {
    if (document.querySelector('.write-compile .main').innerText !== 'Recompile') window.restsSince = 0
    else window.restsSince ||= Date.now()
    return window.restsSince && Date.now() - window.restsSince > 1400
  })
  assert.equal(await page.run(() => !document.querySelector('.write-problems')), worked, await page.text('.write-problems'))
}
const saved = async (page, name, words) => {
  for (let tries = 0; tries < 200 && !read(name).includes(words); tries++) await new Promise((done) => setTimeout(done, 25))
  assert.ok(read(name).includes(words), read(name))
}

step('a new paper with a PDF beside the text', async (page) => {
  await page.see('Rubber tensile tests')
  await importFile(page, 'batches.csv')
  await cellIs(page, 4, 2, '16')
  await page.click('.page-tabs button', 'Manuscript')
  await page.picture('start')
  await page.click('.paper-ways button', 'Start a new paper')
  await page.picture('new')
  await page.click('.dialog button.main', 'Start')
  await page.untilWithin(PDF_PATIENCE, 'the first PDF', () => Boolean(document.querySelector('.pdf-page canvas')))
  await compiled(page)
  await page.picture('first')
})

/** Puts the cursor at the end of a line of main.tex and types. */
const typeAt = async (page, line, words) => {
  await page.click('.project-leaf', 'main.tex')
  await page.click('.cm-line', line)
  await page.press('End')
  await page.type(words)
}

step('linked numbers in the text, with suggestions while typing', async (page) => {
  await page.click('.page-tabs button', 'Worksheet')
  await chooseMenu(page, 'Analysis', 'Descriptive statistics')
  await choose(page, 'Group by', 'A(L) · batch')
  await seeIn(page, 'Statistics', '13.00')
  for (const [result, name] of [['Mean, A', 'meanA'], ['Mean, B', 'meanB']]) {
    await page.click('.page-tabs button', 'Manuscript')
    await chooseMenu(page, 'Manuscript', 'Link a number')
    await page.click('.paper-results button', result)
    await page.fillIn('.dialog input.mono', name)
    await page.click('.dialog button.main', 'Link this number')
    await page.until('the closed window', () => !document.querySelector('.dialog'))
  }
  await typeAt(page, 'Write here what you found.', ' The mean strength of batch A was \\mea')
  await page.see('Mean', '.cm-tooltip-autocomplete')
  await page.picture('suggestions')
  await new Promise((done) => setTimeout(done, 100)) // A list that just opened takes no key.
  await page.press('Tab')
  await page.type(' MPa.')
  await saved(page, 'main.tex', 'batch A was \\meanA{} MPa.')
  await compiled(page)
  await page.picture('number')
})

step('a mistake is explained, and one click corrects it', async (page) => {
  await typeAt(page, 'Write here what it means.', ' Batch B reached \\meanBB{} MPa.')
  await page.see('Change it to \\meanB', '.write-problems')
  await page.picture('mistake')
  await page.click('.write-problems button.main', 'Change it to')
  await saved(page, 'main.tex', 'reached \\meanB{} MPa.')
  await compiled(page)
  await page.picture('corrected')
})

step('the Visual Editor shows the same text', async (page) => {
  const before = read('main.tex')
  await page.click('.write-kinds button', 'Visual Editor')
  await page.picture('visual')
  await page.click('.cm-line', 'Batch B reached')
  await page.press('End') // The end of this row on the screen
  await page.press('End') // The end of the paragraph
  await page.press('Enter')
  await page.type('A new paragraph. ')
  await page.press('Ctrl+b')
  await page.type('Strong')
  await page.press('Ctrl+b')
  await page.type(' words.')
  await saved(page, 'main.tex', 'MPa.\n\nA new paragraph. \\textbf{Strong} words.')
  assert.equal(read('main.tex').replace('\n\nA new paragraph. \\textbf{Strong} words.', ''), before)
  await page.click('.write-format button', 'Table')
  await page.click('.write-format button', 'Equation')
  await page.picture('visual-typed')
  await compiled(page)
})

step('find and replace, here and in all files', async (page) => {
  await page.click('.write-kinds button', 'Code Editor')
  await page.press('Ctrl+f')
  await page.fillIn('.write-find input', 'batch')
  await page.see('3 found', '.write-find')
  await page.press('Enter')
  await page.see(' of 3', '.write-find')
  await page.fillIn('.write-find input:nth-of-type(2)', 'group')
  await page.picture('find')
  await page.click('.write-find button', 'Replace all')
  await page.see('3 places changed in main.tex', '.toast')
  await saved(page, 'main.tex', 'strength of group A')
  await page.click('.action-bar button', 'Undo')
  await saved(page, 'main.tex', 'strength of batch A')
  await page.click('.write-find button', 'Close')
  await page.click('.cm-line', 'Write here what you found.')
  await page.press('Home')
  await page.press('End')
  await page.click('.write-number button', 'In 1 place')
  await page.see('main.tex, 32', '.write-hits')
  await page.picture('find-everywhere')
  await page.click('.write-find button', 'Close')
})

step('a file that another program changed too is never lost', async (page) => {
  const comeBack = () => page.run(() => window.dispatchEvent(new Event('focus')))
  const change = (words) => writeFileSync(file('main.tex'), read('main.tex').replace('Write here what you did.', words))
  change('We pulled four samples.')
  await comeBack()
  await page.see('We pulled four samples.', '.cm-line') // Nothing was typed here, so the new text just appears.
  const line = '\\section{Methods}'
  await page.click('.cm-line', line)
  await page.press('End')
  await page.type('% mine')
  writeFileSync(file('main.tex'), read('main.tex').replace('% mine', '').replace('four samples', 'five samples'))
  await page.type(' too')
  await page.see('was changed here and in another program', '.write-note')
  await page.picture('two-programs')
  await page.click('.write-note button', 'Compare and choose')
  await page.see('five samples', '.dialog')
  await page.picture('compare')
  await page.click('.dialog label, .dialog [role=radio]', 'Keep the text from the other program')
  await page.click('.dialog button.main')
  await page.see('The other text is kept as a copy', '.toast')
  await page.see('We pulled five samples.', '.cm-line')
  assert.ok(!read('main.tex').includes('% mine'))
  assert.ok(globSync(path.join(app.getPath('home'), '**/paper/kept/*').replaceAll('\\', '/')).some((copy) => readFileSync(copy, 'utf8').includes('% mine')))
  await compiled(page)
})

step('a second text file, and a source', async (page) => {
  await chooseMenu(page, 'File', 'New text file')
  await page.fillIn('.dialog input', 'sections/extra')
  await page.click('.dialog button.main', 'Make the file')
  await page.until('the new file', () => document.querySelector('.project-leaf[aria-current]')?.innerText === 'sections/extra.tex')
  await page.click('.cm-content')
  await page.type('Extra words from \\cite{Sun2012}.')
  await saved(page, 'extra.tex', 'Extra words')
  await page.click('.project-leaf', 'refs.bib')
  await page.click('.cm-content')
  await page.type('@article{Sun2012, author = {Sun, J.}, title = {Tough hydrogels}, journal = {Nature}, year = {2012}}')
  await typeAt(page, 'We pulled five samples.', ' \\input{sections/extra')
  await saved(page, 'main.tex', '\\input{sections/extra}')
  await compiled(page)
  await page.click('.write-kinds button', 'Visual Editor')
  await page.see('sections/extra', '.visual-line-card')
  await page.see('Tough hydrogels', '.visual-sources')
  await page.picture('sources')
})

step('every size, in light and in dark', async (page) => {
  await everySize(page)
  await page.resize(1440, 900)
  await page.click('.write-kinds button', 'Code Editor')
  await everySize(page)
})

step('the last words are saved when the window closes', async (page, window) => {
  const keepsRunning = new BrowserWindow({ show: false }) // Without a window, the app would end before the check.
  const asked = []
  dialog.showMessageBox = async (_window, options) => ({ response: asked.push(options.message) > 1 ? 1 : 0 })
  await page.resize(1440, 900)
  await page.click('.write-kinds button', 'Code Editor')
  await page.click('.project-leaf', 'sections/extra.tex')
  await page.click('.cm-line', 'Extra words')
  await page.press('End')
  await page.type(' Kept.')
  writeFileSync(file('extra.tex'), 'From another program.')
  window.close()
  await page.until('the window stays', () => document.querySelector('.write-note')?.innerText.includes('another program'))
  await page.click('.project-leaf', 'refs.bib')
  await page.click('.cm-line', 'Sun2012')
  await page.press('Ctrl+End')
  await page.type('% last')
  const closed = new Promise((done) => window.once('closed', done))
  window.close()
  await closed
  assert.match(read('refs.bib'), /% last$/)
  assert.equal(read('extra.tex'), 'From another program.')
  assert.equal(asked.length, 2)
  keepsRunning.destroy()
})

runSteps()
