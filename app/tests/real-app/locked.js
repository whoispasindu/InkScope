/** Locked copies in the real app: make one, open it again, and what happens with a wrong password or a damaged file. */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { answerDialog } from './driver.js'
import { read, saved, typeAt } from './paperSteps.js'
import { cellIs, chooseMenu, everySize, importFile, runSteps, step } from './steps.js'

const PASSWORD = 'blue river seven'
const closed = (page) => page.until('the closed window', () => !document.querySelector('.dialog'))
/** A copy takes some seconds, because a password must be slow to guess. */
const PATIENCE = 60
let copy = ''
const fields = '.dialog .locked-pair label:nth-of-type'

step('a project with a sheet and a paper', async (page, window) => {
  copy = path.join(path.dirname(window.webContents.session.getStoragePath()), 'Strength.locked.age')
  await page.see('Rubber tensile tests')
  await importFile(page, 'batches.csv')
  await cellIs(page, 4, 2, '16')
  await page.click('.page-tabs button', 'Manuscript')
  await page.click('.paper-ways button', 'Start a new paper')
  await page.click('.dialog button.main', 'Start')
  await page.until('the editor', () => Boolean(document.querySelector('.cm-line')))
  await typeAt(page, 'Write here what you found.', ' Typed just before the copy.')
})

step('the window asks for a good password, twice, and that it is saved', async (page) => {
  await chooseMenu(page, 'File', 'Make a locked copy')
  await page.see('KB.', '.dialog .choices') // The size, which also means that the text is saved
  await saved(page, 'main.tex', 'Typed just before the copy.')
  await page.picture('empty')
  const off = () => page.run(() => document.querySelector('.dialog button.main').disabled)
  await page.fillIn(`${fields}(1) input`, 'blue river')
  await page.see('2 more letters needed.', '.locked-help')
  await page.fillIn(`${fields}(1) input`, PASSWORD)
  await page.fillIn(`${fields}(2) input`, 'blue rivet')
  await page.see('The two passwords are different.', '.locked-help')
  await page.picture('different')
  await page.click('.locked-help button', 'Make one for me')
  const made = await page.run(() => [...document.querySelectorAll('.dialog .locked-pair input')].map((field) => `${field.type} ${field.value}`))
  assert.match(made[0], /^text (\w{4}-){3}\w{4}$/)
  assert.equal(made[0], made[1])
  await page.fillIn(`${fields}(1) input`, PASSWORD)
  await page.fillIn(`${fields}(2) input`, PASSWORD)
  await page.see('Long enough.', '.locked-help')
  assert.equal(await off(), true)
  await page.click('.locked-warning [role=checkbox]')
  assert.equal(await off(), false)
  await everySize(page)
  await page.resize(1440, 900)
})

step('no name, no copy; then the copy is made and checked', async (page) => {
  answerDialog()
  await page.click('.dialog button.main', 'Choose where to save')
  await page.until('the same window', () => document.querySelector('.dialog button.main')?.disabled === false)
  answerDialog(copy)
  await page.click('.dialog button.main', 'Choose where to save')
  await page.see('Making the locked copy', '.dialog')
  await page.picture('work')
  await page.untilWithin(PATIENCE, 'the copy', () => document.querySelector('.dialog')?.innerText.includes('The locked copy is ready'))
  await page.picture('ready')
  assert.ok(readFileSync(copy).toString('latin1').startsWith('age-encryption.org/v1\n'))
  await page.click('.dialog button.main', 'Close')
  await closed(page)
})

step('the other kind of copy can be stopped, and leaves nothing', async (page) => {
  const other = copy.replace('Strength', 'Other')
  answerDialog(other)
  await page.click('.project-name')
  await page.click('[role=menuitem]', 'Make a locked copy')
  await page.click('.dialog .choices button', 'To share it')
  await page.click('.locked-help button', 'Make one for me')
  await page.click('.locked-warning [role=checkbox]')
  await page.click('.dialog button.main', 'Choose where to save')
  await page.click('.dialog button', 'Stop')
  await closed(page)
  assert.equal(existsSync(other), false)
})

step('a wrong password is said, and the right one makes a normal folder', async (page) => {
  await page.press('Ctrl+o')
  answerDialog(copy)
  await page.click('.start-actions button', 'Open a locked copy')
  await page.see('Strength.locked.age', '.dialog')
  await page.see(path.join('InkScope', 'Strength'), '.dialog .start-folder-path')
  for (const words of ['Look at capital letters', 'this file may be damaged']) {
    await page.fillIn('.dialog input', 'Blue river seven')
    await page.press('Enter')
    await page.untilWithin(PATIENCE, words, (wanted) => document.querySelector('.locked-problem')?.innerText.includes(wanted), words)
  }
  await everySize(page)
  await page.resize(1440, 900)
  await page.fillIn('.dialog input', PASSWORD)
  await page.press('Enter')
  await page.untilWithin(PATIENCE, 'the open project', () => Boolean(document.querySelector('.project-name')))
  await page.see('It is a normal folder now.', '.toast')
  await cellIs(page, 4, 2, '16')
  assert.equal(await page.text('.project-name'), 'batches') // The folder has the name of the file, and the project keeps its own.
  await page.click('.page-tabs button', 'Manuscript')
  await page.see('Typed just before the copy.', '.cm-content')
  await page.picture('opened')
})

step('a damaged file opens nothing', async (page) => {
  const bytes = readFileSync(copy)
  bytes[bytes.length - 20] ^= 1
  const bad = copy.replace('Strength', 'Bad')
  writeFileSync(bad, bytes)
  await page.press('Ctrl+o')
  answerDialog(bad)
  await page.click('.title-bar button', 'File')
  await page.click('[role=menuitem]', 'Open a locked copy')
  await page.fillIn('.dialog input', PASSWORD)
  await page.press('Enter')
  await page.untilWithin(PATIENCE, 'the damaged file', () => document.querySelector('.dialog')?.innerText.includes('This locked copy is damaged'))
  await page.picture('damaged')
  await page.click('.dialog button.main', 'Close')
  await closed(page)
  assert.ok(read('main.tex')) // The opened project is still there.
  await page.picture('start')
})

runSteps()
