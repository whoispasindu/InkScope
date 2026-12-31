/**
 * Runs the steps of a test one after another in the real app. `pnpm test:app` runs all of them.
 * With a folder at the end (`pnpm test:app <folder>`), a picture of every screen is saved there.
 */
import { app } from 'electron'
import assert from 'node:assert/strict'
import path from 'node:path'
import { startApp } from './driver.js'

const pictures = process.argv.slice(2).find((value) => !value.startsWith('-') && !value.endsWith('.js'))
const steps = []

export const fixtures = path.join(import.meta.dirname, '../../../fixtures')
export const step = (name, work) => steps.push({ name, work })

export const cellIs = (page, row, column, text) =>
  page.until(`cell ${row}, ${column} is “${text}”`, (r, c, wanted) => document.querySelector(`.sheet-row[aria-rowindex="${r}"] [aria-colindex="${c}"]`)?.innerText === wanted, row, column, text)
export const placeIs = (page, text) => page.until(`the active place is ${text}`, (wanted) => document.querySelector('.sheet-place')?.innerText === wanted, text)
export const cellPoint = (row, column) => [`.sheet-row[aria-rowindex="${row}"] [aria-colindex="${column}"]`, '']
export const chooseMenu = async (page, menu, item) => {
  await page.click('.title-bar button', menu)
  await page.click('[role=menuitem]', item)
}

/** Chooses in a field of the settings on the right, by the label of the field */
export const choose = async (page, label, value) => {
  await page.until(label, (name) => Boolean(document.querySelector(`.panel select[aria-label="${name}"]`)), label)
  await page.run((name, wanted) => {
    const field = document.querySelector(`.panel select[aria-label="${name}"]`)
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(field, [...field.options].find((item) => item.text === wanted).value)
    field.dispatchEvent(new Event('change', { bubbles: true }))
  }, label, value)
}

/** The open screen must fit in every window size, in light and in dark. */
export async function everySize(page) {
  for (const mode of ['light', 'dark']) {
    await page.run((value) => window.inkscope.setAppearance(value), mode)
    for (const [width, height] of [[1440, 900], [1100, 760], [900, 640], [680, 520]]) {
      await page.resize(width, height)
      const wider = await page.run(() => document.documentElement.scrollWidth > window.innerWidth)
      assert.equal(wider, false, `the page is too wide at ${width} px`)
      await page.picture(`${mode}-${width}`)
    }
  }
}

async function main() {
  const { page } = await startApp()
  const take = page.picture.bind(page)
  const part = path.basename(process.argv.find((value) => value.endsWith('.js')) ?? 'test', '.js')
  let number = 0
  page.picture = async (name) => pictures && take(path.join(pictures, `${part}-${String(++number).padStart(2, '0')}-${name}.png`))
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

/** Electron opens only after the test file is read, so nothing here may wait at the top level. */
export function runSteps() {
  setTimeout(() => process.exit(3), 90_000).unref()
  main().then(
    (failed) => end(failed ? 1 : 0),
    (error) => {
      console.log(error)
      end(2)
    },
  )
}
