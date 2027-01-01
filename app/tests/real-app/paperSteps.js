/** What the tests of the paper editor share */
import { app } from 'electron'
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { cellIs, cellPoint, importFile } from './steps.js'

/** Seconds for a PDF on a busy computer */
const PDF_PATIENCE = 60
/** The path of a file of the paper */
export const file = (name) => globSync(path.join(app.getPath('home'), `**/${name}`).replaceAll('\\', '/'))[0]
export const read = (name) => readFileSync(file(name), 'utf8')
/** Waits until the last change is compiled, and says if it worked. A compile starts 1.1 seconds after the last key. */
export const compiled = async (page, worked = true) => {
  await page.run(() => void (window.restsSince = 0))
  await page.untilWithin(PDF_PATIENCE, 'the end of the compile', () => {
    if (document.querySelector('.write-compile .main').innerText !== 'Recompile') window.restsSince = 0
    else window.restsSince ||= Date.now()
    return window.restsSince && Date.now() - window.restsSince > 1400
  })
  assert.equal(await page.run(() => !document.querySelector('.write-problems')), worked, await page.text('.write-problems'))
}
/** Waits until a file on the disk has these words. */
export const saved = async (page, name, words) => {
  for (let tries = 0; tries < 200 && !read(name).includes(words); tries++) await new Promise((done) => setTimeout(done, 25))
  assert.ok(read(name).includes(words), read(name))
}

/** The editor scrolls to its old place one frame after it opens a file or changes its look. A click before that would hit another line. */
const standsStill = (page) =>
  page.until('a page that stands still', async () => {
    const places = []
    for (let frame = 0; frame < 4; frame++) {
      await new Promise((next) => requestAnimationFrame(next))
      places.push(document.querySelector('.cm-scroller').scrollTop)
    }
    return places.every((place) => place === places[0])
  })

export const openFile = async (page, name) => {
  await page.click('.project-leaf', name)
  await page.until(`the open file ${name}`, (wanted) => document.querySelector('.project-leaf[aria-current]')?.innerText === wanted, name)
  await standsStill(page)
}

/** “Code Editor” or “Visual Editor” */
export const openEditor = async (page, name) => {
  await page.click('.write-kinds button', name)
  await standsStill(page)
}

/** Puts the cursor at the end of a line of main.tex and types. */
export const typeAt = async (page, line, words) => {
  await openFile(page, 'main.tex')
  await page.click('.cm-line', line)
  await page.press('End')
  await page.type(words)
}

/** The first step of each test: a sheet, and a new paper with its PDF */
export const newPaper = async (page) => {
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
}

/** In the open window “Link a number or graph” */
export const linkNumber = async (page, result, name) => {
  await page.see('Link a number or graph', '.dialog')
  await page.click('.paper-results button', result)
  await page.fillIn('.dialog input.mono', name)
  await page.see(`\\${name}{}`, '.dialog .hint')
  await page.click('.dialog button.main', 'Link this number')
  await page.until('the closed window', () => !document.querySelector('.dialog'))
}

/** F2 opens a cell only when its old value is there, so this waits until it can be seen. */
export const setCell = async (page, row, column, old, text) => {
  await page.click('.page-tabs button', 'Worksheet')
  await cellIs(page, row, column, old)
  await page.click(...cellPoint(row, column))
  await page.press('F2')
  await page.fillIn('.sheet-input', text)
  await page.press('Enter')
  await cellIs(page, row, column, text)
}
