/** The files of a paper in the real app: changes in many places, by another program, in more files, and just before the end. */
import { app, BrowserWindow, dialog } from 'electron'
import assert from 'node:assert/strict'
import { globSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { answerDialog } from './driver.js'
import { compiled, file, newPaper, openEditor, openFile, read, saved, typeAt } from './paperSteps.js'
import { chooseMenu, runSteps, step } from './steps.js'

step('a new paper with a PDF beside the text', newPaper)

step('find and replace, and take it back', async (page) => {
  await typeAt(page, 'Write here what you found.', ' The strength of batch A, batch B and Batch C.')
  await page.press('Ctrl+f')
  await page.fillIn('.write-find input', 'batch')
  await page.see('4 found', '.write-find')
  await page.press('Enter')
  await page.see(' of 4', '.write-find')
  await page.fillIn('.write-find input:nth-of-type(2)', 'group')
  await page.picture('find')
  await page.click('.write-find button', 'Replace all')
  await page.see('4 places changed in main.tex', '.toast')
  await saved(page, 'main.tex', 'strength of group A')
  await page.click('.action-bar button', 'Undo')
  await saved(page, 'main.tex', 'strength of batch A')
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
  assert.ok(globSync(path.join(app.getPath('home'), '**/paper/kept/*/*').replaceAll('\\', '/')).some((copy) => readFileSync(copy, 'utf8').includes('% mine')))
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
  await openFile(page, 'refs.bib')
  await page.click('.cm-content')
  await page.type('@article{Sun2012, author = {Sun, J.}, title = {Tough hydrogels}, journal = {Nature}, year = {2012}}')
  await typeAt(page, 'We pulled five samples.', ' They were dry.')
  await page.press('Enter')
  await page.type('\\input{sections/extra}')
  await saved(page, 'main.tex', '\\input{sections/extra}')
  await compiled(page)
  await openEditor(page, 'Visual Editor')
  await page.see('sections/extra', '.visual-line-card')
  await page.see('Tough hydrogels', '.visual-sources')
  await page.picture('sources')
})

step('a missing package is offered and never downloaded without a yes, and the PDF can be saved', async (page) => {
  const save = async (name, act) => { // The message of the last save can still be there, so each save has its own name.
    const pdf = path.join(app.getPath('home'), name)
    answerDialog(pdf)
    await act()
    await page.see(`The PDF is saved as ${name}`, '.toast')
    assert.equal(readFileSync(pdf).subarray(0, 5).toString(), '%PDF-')
    rmSync(pdf)
  }
  await openEditor(page, 'Code Editor')
  await save('My paper.pdf', () => chooseMenu(page, 'File', 'Save the PDF'))
  await typeAt(page, '\\usepackage{hyperref}', '\\usepackage{tikz-feynman}')
  await compiled(page, false)
  await page.picture('missing')
  await page.click('.write-problems button', 'Download')
  await page.see('Only the names of the missing package files', '.dialog')
  await page.picture('download')
  await page.click('.dialog button', 'Not now')
  await chooseMenu(page, 'File', 'Save the PDF')
  await page.see('Save the old PDF?', '.dialog')
  await save('My old paper.pdf', () => page.click('.dialog button.main', 'Save it'))
  await page.click('.action-bar button', 'Undo')
  await compiled(page)
})

step('the last words are saved when the window closes', async (page, window) => {
  const keepsRunning = new BrowserWindow({ show: false }) // Without a window, the app would end before the check.
  const asked = []
  dialog.showMessageBox = async (_window, options) => ({ response: asked.push(options.message) > 1 ? 1 : 0 })
  await page.resize(1440, 900)
  await openEditor(page, 'Code Editor')
  await openFile(page, 'sections/extra.tex')
  await page.click('.cm-line', 'Extra words')
  await page.press('End')
  await page.type(' Kept.')
  writeFileSync(file('extra.tex'), 'From another program.')
  window.close()
  await page.until('the window stays', () => document.querySelector('.write-note')?.innerText.includes('another program'))
  while (!asked.length) await new Promise((done) => setTimeout(done, 20)) // A second close before this question would do nothing.
  await openFile(page, 'refs.bib')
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
