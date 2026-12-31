/**
 * Uses the real app like a person and checks what is on the screen. Run it with `pnpm test:app`.
 * With a folder at the end (`pnpm test:app <folder>`), it also saves a picture of every screen there.
 */
import { app } from 'electron'
import assert from 'node:assert/strict'
import path from 'node:path'
import { answerDialog, catchCopies, slowness, startApp } from './driver.js'

const pictures = process.argv.slice(2).find((value) => !value.startsWith('-') && value !== import.meta.filename && !value.endsWith('test.js'))
const fixtures = path.join(import.meta.dirname, '../../../fixtures')
const copied = catchCopies()
const steps = []
const step = (name, work) => steps.push({ name, work })

const cellIs = (page, row, column, text) =>
  page.until(`cell ${row}, ${column} is “${text}”`, (r, c, wanted) => document.querySelector(`.sheet-row[aria-rowindex="${r}"] [aria-colindex="${c}"]`)?.innerText === wanted, row, column, text)
const placeIs = (page, text) => page.until(`the active place is ${text}`, (wanted) => document.querySelector('.sheet-place')?.innerText === wanted, text)
const cellPoint = (row, column) => [`.sheet-row[aria-rowindex="${row}"] [aria-colindex="${column}"]`, '']
const chooseMenu = async (page, menu, item) => {
  await page.click('.title-bar button', menu)
  await page.click('[role=menuitem]', item)
}

step('import a CSV file into a new project', async (page) => {
  await page.see('Rubber tensile tests')
  await page.picture('start')
  answerDialog(path.join(fixtures, 'tensile.csv'))
  await page.press('Ctrl+i')
  await page.see('All 11 rows can be read')
  await page.picture('import')
  await page.click('button.main', 'Import 1 table')
  await page.click('.dialog button.main', 'Open worksheet')
  await cellIs(page, 11, 2, '189')
})

step('B1 to B3 show a mean of 32', async (page) => {
  await placeIs(page, 'B1')
  await page.press('Shift+ArrowDown')
  await page.press('Shift+ArrowDown')
  await placeIs(page, 'B1:B3')
  await page.see('Mean 32', '.status-bar')
  await page.see('Count 3', '.status-bar')
  await page.picture('worksheet')
})

step('move with the keyboard', async (page) => {
  await page.press('Ctrl+End')
  await placeIs(page, 'G11')
  await page.press('Home')
  await placeIs(page, 'A11')
  await page.press('Ctrl+Home')
  await placeIs(page, 'A1')
  await page.press('Ctrl+ArrowDown')
  await placeIs(page, 'A11')
  await page.press('Ctrl+a')
  await placeIs(page, 'A:G')
})

step('edit a cell, undo and redo', async (page) => {
  await page.click(...cellPoint(1, 2))
  await page.press('5')
  await page.type('0.25')
  await page.press('Enter')
  await cellIs(page, 1, 2, '50.25')
  await placeIs(page, 'B2')
  await page.see('1 edited cell', '.sheet-bar')
  await page.press('Ctrl+z')
  await cellIs(page, 1, 2, '0')
  await page.press('Ctrl+y')
  await cellIs(page, 1, 2, '50.25')
  await page.press('Ctrl+z')
  await cellIs(page, 1, 2, '0')
  await page.press('F2')
  await page.type('999')
  await page.press('Escape')
  await cellIs(page, 2, 2, '36')
})

step('refuse text in a column of numbers', async (page) => {
  await page.click(...cellPoint(3, 2))
  await page.press('F2')
  await page.fillIn('.sheet-input', 'hello')
  await page.press('Enter')
  await page.until('a message', () => document.querySelector('.toast')?.innerText.length > 5)
  await cellIs(page, 3, 2, '60')
})

step('copy to and paste from another program', async (page) => {
  await page.click(...cellPoint(2, 1))
  await page.press('Shift+ArrowRight')
  await page.press('Shift+ArrowDown')
  await page.press('Ctrl+c')
  await page.see('Copied 2 rows', '.toast')
  assert.equal(copied.text, '10\t36\n20\t60\n')
  await page.click(...cellPoint(12, 1))
  await page.paste('110\t200\r\n120\t210\r\n')
  await cellIs(page, 13, 2, '210')
  await page.see('13 rows', '.status-bar')
  await page.press('Ctrl+z')
  await page.see('11 rows', '.status-bar')
})

step('fill down by dragging the corner', async (page) => {
  await page.click(...cellPoint(1, 1))
  await page.press('Shift+ArrowDown')
  await placeIs(page, 'A1:A2')
  const from = await page.middleOf('[data-fill]')
  const to = await page.middleOf(...cellPoint(5, 1))
  await page.mouse('mousePressed', from.x, from.y)
  await page.mouse('mouseMoved', to.x, to.y)
  await page.mouse('mouseReleased', to.x, to.y)
  await placeIs(page, 'A1:A5')
  await page.click(...cellPoint(2, 1))
  await page.press('Delete')
  await cellIs(page, 2, 1, '')
  await page.press('Ctrl+z')
  await cellIs(page, 2, 1, '10')
})

step('sort and filter without changing the data', async (page) => {
  await page.click(...cellPoint(1, 2))
  await page.click('.sheet-toolbar button', 'Sort')
  await page.click('[role=menuitem]', 'largest first')
  await cellIs(page, 1, 2, '189')
  await page.see('11', '.sheet-row[aria-rowindex="1"] .sheet-row-head')
  await page.click('.sheet-toolbar button', 'Filter')
  await page.see('Show rows where B', '.sheet-form')
  await page.picture('filter')
  await page.fillIn('.sheet-form input', '100')
  await page.press('Enter')
  await page.see('5 of 11 rows', '.sheet-view')
  await cellIs(page, 5, 2, '108')
  await page.click('.sheet-toolbar button', 'Filter')
  await page.fillIn('.sheet-form input', '9999')
  await page.press('Enter')
  await page.see('No rows match', '.toast')
  await page.press('Escape')
  await page.click('.sheet-view')
  await cellIs(page, 1, 2, '0')
})

step('add a formula column and refuse a circular one', async (page) => {
  await page.click(...cellPoint(1, 2))
  await page.click('.sheet-toolbar button', 'Formula')
  await page.fillIn('.sheet-form label:nth-of-type(1) input', 'Double')
  await page.fillIn('.sheet-form label:nth-of-type(2) input', 'H + 1')
  await page.picture('formula')
  await page.press('Enter')
  await page.see('H', '.sheet-problem')
  await page.fillIn('.sheet-form label:nth-of-type(2) input', 'B * 2')
  await page.press('Enter')
  await cellIs(page, 2, 8, '72')
  await page.see('Calculated here', '.panel')
  await page.picture('calculated')
})

step('no average for different units', async (page) => {
  await page.click(...cellPoint(1, 2))
  await page.fillIn('.panel [aria-label=Units]', 'kPa')
  await page.press('Enter')
  await page.until('the unit', () => [...document.querySelectorAll('.sheet-label')].some((row) => row.innerText.includes('kPa')))
  await page.click(...cellPoint(1, 2))
  await page.press('Shift+ArrowLeft')
  await page.see('No average', '.status-bar')
})

step('search and help', async (page) => {
  await page.press('Ctrl+k')
  await page.type('gel_c')
  await page.see('gel_c_kPa', '.sheet-search-item')
  await page.picture('search')
  await page.press('Enter')
  await placeIs(page, 'Column F')
  await chooseMenu(page, 'Help', 'Keyboard shortcuts')
  await page.see('Fill down', '.dialog')
  await page.picture('shortcuts')
  await page.press('Escape')
  await chooseMenu(page, 'Help', 'Short guide')
  await page.see('Edit with undo', '.dialog')
  await page.picture('guide')
  await page.press('Escape')
})

step('rename the sheet', async (page) => {
  await page.run(() => document.querySelector('.sheet-tab').focus())
  await page.press('F2')
  await page.fillIn('.sheet-tab-edit input', 'Gels')
  await page.press('Enter')
  await page.see('Gels', '.sheet-toolbar')
})

step('everything is saved and comes back', async (page) => {
  await page.see('Saved on this computer', '.status-bar')
  await page.press('Ctrl+o')
  await page.see('tensile')
  await page.picture('recent')
  await page.click('button', 'tensile')
  await cellIs(page, 2, 2, '36')
  await page.press('Ctrl+End')
  await cellIs(page, 11, 8, '378')
  await page.see('Gels', '.sheet-toolbar')
})

for (const [name, sheet] of [['Rubber', 'NR60'], ['spectra', 'Raman'], ['Penguin', 'penguins'], ['gravitational', 'fig1']]) {
  step(`open the example ${name}`, async (page) => {
    await page.press('Ctrl+o')
    await page.click('button', name)
    await page.see(sheet, '.sheet-tabs')
    await page.until('cells', () => [...document.querySelectorAll('.sheet-cell')].some((item) => item.innerText))
    await page.until('statistics', () => document.querySelector('.panel')?.innerText.includes('Quick statistics\nN'))
    await page.picture(`example-${name}`)
  })
}

step('import several files into the open project, also Excel', async (page) => {
  answerDialog(path.join(fixtures, 'real/materials/rubber.xlsx'), path.join(fixtures, 'strength.csv'), path.join(import.meta.dirname, 'driver.js'))
  await page.press('Ctrl+i')
  await page.see('rubber.xlsx')
  await page.see('strength.csv')
  await page.until('all files are read', () => {
    const button = [...document.querySelectorAll('button.main')].find((item) => /^Import \d+ table/.test(item.innerText.trim()))
    return button && !button.disabled
  })
  await page.picture('import-many')
  await page.click('button', 'driver.js')
  await page.picture('import-wrong-file')
  await page.click('[aria-label^="Remove driver.js"], [title^="Remove driver.js"]')
  await page.until('the wrong file is gone', () => !document.body.innerText.includes('driver.js'))
  await page.click('button.main', 'Import 6 tables')
  await page.see('6 tables imported', '.dialog')
  await page.picture('import-many-done')
  await page.click('.dialog button.main', 'Open worksheet')
  await page.until('all sheets', () => document.querySelectorAll('.sheet-tab').length === 10)
  await page.press('Ctrl+z')
  await page.until('undo takes the import back', () => document.querySelectorAll('.sheet-tab').length === 4)
  await page.press('Ctrl+y')
  await page.until('redo brings it back', () => document.querySelectorAll('.sheet-tab').length === 10)
})

step('add an empty column, type in it and remove it', async (page) => {
  await page.click('.sheet-tab', 'strength')
  await page.see('strength', '.sheet-toolbar')
  const before = await page.run(() => Number(document.querySelector('.sheet-grid').getAttribute('aria-colcount')))
  await page.click('.sheet-toolbar button', 'Column')
  slowness.cells = 150 // Typing works at once, also before the new cells are there.
  await page.click('[role=menuitem]', 'Add a column for dates')
  await page.until('one more column', (count) => Number(document.querySelector('.sheet-grid').getAttribute('aria-colcount')) === count, before + 1)
  await page.press('2')
  await page.type('026-12-31')
  await page.press('Enter')
  slowness.cells = 0
  await cellIs(page, 1, before + 1, '2026-12-31')
  await page.picture('dates')
  await page.click('.panel button', 'Remove this column')
  await page.until('the column is gone', (count) => Number(document.querySelector('.sheet-grid').getAttribute('aria-colcount')) === count, before)
})

step('every window size in light and dark', async (page) => {
  for (const mode of ['light', 'dark']) {
    await page.run((value) => window.inkscope.setAppearance(value), mode)
    for (const [width, height] of [[1440, 900], [1100, 760], [900, 640], [680, 520]]) {
      await page.resize(width, height)
      const wider = await page.run(() => document.documentElement.scrollWidth > window.innerWidth)
      assert.equal(wider, false, `the page is too wide at ${width} px`)
      await page.picture(`${mode}-${width}`)
    }
  }
})

async function main() {
  const { page } = await startApp()
  const take = page.picture.bind(page)
  let number = 0
  page.picture = async (name) => pictures && take(path.join(pictures, `${String(++number).padStart(2, '0')}-${name}.png`))
  let failed = 0
  for (const { name, work } of steps) {
    try {
      const start = Date.now()
      await work(page)
      console.log(`ok   ${name} (${Date.now() - start} ms)`)
    } catch (error) {
      failed++
      console.log(`FAIL ${name}\n${error.stack}`)
      await page.picture('failed')
      break // The next steps need this one.
    }
  }
  if (page.problems.length) console.log(`FAIL messages in the console\n${page.problems.join('\n')}`)
  return failed + page.problems.length
}

const end = (code) => {
  app.once('quit', () => process.exit(code))
  app.quit()
}
setTimeout(() => process.exit(3), 90_000).unref()
// Electron opens only after this file is read, so nothing here may wait at the top level.
main().then(
  (failed) => end(failed ? 1 : 0),
  (error) => {
    console.log(error)
    end(2)
  },
)
