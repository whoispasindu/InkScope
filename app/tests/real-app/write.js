/** Writes a LaTeX paper in the real app like a person: the story of Phase 10 in Plan.md. */
import assert from 'node:assert/strict'
import { compiled, newPaper, read, saved, typeAt } from './paperSteps.js'
import { choose, chooseMenu, everySize, runSteps, seeIn, step } from './steps.js'

step('a new paper with a PDF beside the text', newPaper)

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

step('a number shows every place in the paper that uses it', async (page) => {
  await page.click('.write-kinds button', 'Code Editor')
  await page.click('.tex-number', '\\meanA')
  await page.click('.write-number button', 'In 1 place')
  await page.see('main.tex, 32', '.write-hits')
  await page.picture('find-everywhere')
  await page.click('.write-find button', 'Close')
})

step('every size, in light and in dark', async (page) => {
  await everySize(page)
  await page.resize(1440, 900)
  await page.click('.write-kinds button', 'Code Editor')
  await everySize(page)
})

runSteps()
