/** Makes, changes and reads graphs in the real app like a person, with all four sets of data. */
import assert from 'node:assert/strict'
import path from 'node:path'
import { answerDialog } from './driver.js'
import { cellIs, chooseMenu, everySize, fixtures, runSteps, step } from './steps.js'

const drawn = (page) => page.until('a finished graph', () => Boolean(document.querySelector('.desk-page:not(.busy) canvas')))
const onGraph = (page, text) => page.until(`“${text}” on the graph`, (wanted) => [...document.querySelectorAll('.desk-page text')].some((item) => item.textContent.includes(wanted)), text)
const openPane = (page, name) => page.click('.panel .segments button', name)
const newGraph = (page, kind) => page.click('.sheet-toolbar button', `${kind} graph`)
const backToSheet = (page) => page.click('.page-tabs button', 'Worksheet')

const createGraph = async (page) => {
  await page.click('button.main', 'Create graph')
  await page.until('the saved graph', () => Boolean(document.querySelector('.stage-buttons')))
  await drawn(page)
}

/** The middle of the ring around the selected point, on the screen */
const ring = (page) =>
  page.until('a selected point', () => {
    const box = document.querySelector('.desk-page circle')?.getBoundingClientRect()
    return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  })

/** How many pixels of the curves have nearly this color */
const pixels = (page, red, green, blue) =>
  page.run((...wanted) => {
    const canvas = document.querySelector('.desk-page canvas')
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
    let count = 0
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && wanted.every((value, c) => Math.abs(data[i + c] - value) < 12)) count++
    return count
  }, red, green, blue)

async function importFile(page, file, button = 'Import 1 table') {
  answerDialog(path.join(fixtures, file))
  await page.press('Ctrl+i')
  await page.click('button.main', button)
  await page.click('.dialog button.main', 'Open worksheet')
}

/** A field of Plot Details by its label */
const choose = (page, label, value) =>
  page.run((name, wanted) => {
    const field = document.querySelector(`.panel select[aria-label="${name}"]`)
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(field, [...field.options].find((item) => item.text === wanted).value)
    field.dispatchEvent(new Event('change', { bubbles: true }))
  }, label, value)
const fill = async (page, label, text) => {
  await page.until(label, (name) => Boolean(document.querySelector(`.panel [aria-label="${name}"]`)), label)
  await page.fillIn(`.panel [aria-label="${label}"]`, text)
  await page.press('Enter')
}
const pageBox = (page) => page.run(() => document.querySelector('.desk-page').getBoundingClientRect().toJSON())
/** Moves to a cell of the table below the graph with the keys. The table shows only some rows. */
const goTo = async (page, row, column) => {
  await page.until('the table below the graph', () => (document.querySelector('.data-below .sheet-grid')?.focus(), document.activeElement.matches('.sheet-grid')))
  await page.press('Ctrl+Home')
  for (let i = 1; i < row; i++) await page.press('ArrowDown')
  for (let i = 1; i < column; i++) await page.press('ArrowRight')
}

step('the engine suggests a graph with error bars for the gels', async (page) => {
  await page.see('Rubber tensile tests')
  await importFile(page, 'tensile.csv')
  await cellIs(page, 11, 2, '189')
  await newGraph(page, 'Line and symbol')
  await drawn(page)
  for (const name of ['gel a kPa', 'gel b kPa', 'gel c kPa']) await onGraph(page, name)
  await page.until('five small pictures', () => document.querySelectorAll('.graph-kinds canvas').length === 5)
  await page.see('Suggested', '.graph-kinds [aria-pressed=true]')
  await page.see('Needs a column with group names', '.graph-kinds')
  await page.picture('new-graph')
  await createGraph(page)
})

step('Gel B at 50% goes to cell D6 and back', async (page) => {
  await page.click('button', 'Show or hide the data')
  await goTo(page, 6, 4)
  await page.see('cell D6', '.graph-reader')
  const { x, y } = await ring(page)
  await goTo(page, 2, 2)
  await page.see('cell B2', '.graph-reader')
  await page.clickAt(x, y)
  await page.see('gel b kPa', '.graph-reader')
  await page.see('cell D6', '.graph-reader')
  await page.until('cell D6 is active in the table', () => document.querySelector('.data-below #active-cell')?.innerText === '65')
  await page.picture('point')
  await page.press('ArrowRight')
  await page.see('cell D7', '.graph-reader')
  await page.press('ArrowDown')
  await page.see('cell F7', '.graph-reader')
  await page.press('Escape')
  await page.until('no selected point', () => !document.querySelector('.graph-reader'))
})

step('two quick changes of one curve are both kept', async (page) => {
  await page.click('.plot-obj-curve', 'gel c kPa')
  // Both clicks come before the engine can answer the first one.
  await page.run(() => {
    document.querySelector('.plot-swatch[aria-label="Green"]').click()
    document.querySelector('.panel [aria-label="Hollow symbol"]').click()
  })
  await page.until('hollow symbols', () => document.querySelector('.panel [aria-label="Hollow symbol"]').getAttribute('aria-checked') === 'true')
  await page.until('a green curve', () => document.querySelector('.plot-swatch[aria-label="Green"]').getAttribute('aria-pressed') === 'true')
  await page.press('Ctrl+z')
  await page.press('Ctrl+z')
  await page.until('the old look', () => document.querySelector('.plot-swatch[aria-label="Green"]').getAttribute('aria-pressed') === 'false')
})

step('the look stays when the data changes', async (page) => {
  await page.click('.plot-obj-curve', 'gel b kPa')
  await page.click('.plot-swatch', 'Green')
  await fill(page, 'Curve name', 'Gel B')
  await onGraph(page, 'Gel B')
  await openPane(page, 'Axes')
  await fill(page, 'Y axis title', 'Stress \\sigma (N m^{-2})')
  for (const piece of ['Stress σ (N m', '-2']) await onGraph(page, piece)
  await fill(page, 'X axis title', 'Strain (%)')
  await drawn(page)
  const before = await pixels(page, 11, 149, 124)
  assert.ok(before > 200, `the curve is green: ${before} pixels`)
  await goTo(page, 11, 4)
  await page.press('2')
  await page.type('90')
  await page.press('Enter')
  await onGraph(page, '300') // The axis grew with the new value.
  await onGraph(page, 'Gel B')
  await onGraph(page, 'Stress σ')
  assert.ok((await pixels(page, 11, 149, 124)) > 200, 'the curve is still green')
  await page.press('Ctrl+z')
  await page.until('the axis is back', () => ![...document.querySelectorAll('.desk-page text')].some((item) => item.textContent === '300'))
  await page.click('button', 'Show or hide the data')
  await page.picture('styled')
})

step('axes: range, wrong range, logarithmic scale and back', async (page) => {
  await fill(page, 'X axis to', '50')
  await page.until('no 100 on the X axis', () => ![...document.querySelectorAll('.desk-page text')].some((item) => item.textContent === '60'))
  await fill(page, 'X axis from', '80')
  await page.see('must be smaller', '.panel [role=alert]')
  await fill(page, 'X axis from', '')
  await fill(page, 'X axis to', '')
  await onGraph(page, '100')
  await choose(page, 'Y axis scale', 'Logarithmic')
  await page.see('zero or below', '.panel [role=alert]')
  await drawn(page)
  await page.picture('logarithmic')
  await page.press('Ctrl+z')
  await onGraph(page, '150')
})

step('errors: standard error, band and a caption', async (page) => {
  await openPane(page, 'Errors')
  await choose(page, 'They are', 'Standard error')
  await page.see('the standard error', '.panel')
  await choose(page, 'Drawn as', 'Shaded band')
  await page.see('The shaded band shows', '.panel')
  await drawn(page)
  await page.picture('band')
})

step('a right axis, a shaded area and a hidden curve', async (page) => {
  await page.click('.plot-obj-curve', 'gel c kPa')
  await openPane(page, 'Plot')
  await page.click('.panel [role=switch]', 'Use right Y axis')
  await openPane(page, 'Axes')
  await page.see('Right Y axis', '.panel')
  await page.click('.plot-obj-curve', 'gel a kPa')
  await openPane(page, 'Plot')
  await choose(page, 'Shade up to', 'Gel B')
  await drawn(page)
  await page.picture('right-axis')
  await page.click('.plot-obj-eye', 'Show gel a kPa')
  await page.until('two curves', () => document.querySelector('.status-bar').innerText.includes('2 curves'))
  for (let i = 0; i < 3; i++) await page.press('Ctrl+z')
  await page.until('all three curves', () => document.querySelector('.status-bar').innerText.includes('3 curves'))
})

step('zoom into the data, move the page, and see everything again', async (page) => {
  await page.click('.stage-tools button', 'Zoom into the data')
  const box = await pageBox(page)
  const at = (x, y) => [box.x + box.width * x, box.y + box.height * y]
  await page.mouse('mousePressed', ...at(0.3, 0.3))
  await page.mouse('mouseMoved', ...at(0.4, 0.5))
  await page.mouse('mouseMoved', ...at(0.6, 0.7))
  await page.picture('region')
  await page.mouse('mouseReleased', ...at(0.6, 0.7))
  await page.until('a smaller part of the axis', () => ![...document.querySelectorAll('.desk-page text')].some((item) => item.textContent === '200'))
  await page.picture('zoomed')
  await page.click('.stage-tools button', 'Fit all data')
  await onGraph(page, '200')
  await page.click('.stage-tools button[aria-label="Zoom in"]')
  await page.click('.stage-tools button[aria-label="Zoom in"]')
  await page.click('.stage-tools button', 'Move the page')
  const now = await pageBox(page)
  await page.mouse('mousePressed', 700, 500)
  await page.mouse('mouseMoved', 660, 470)
  await page.mouse('mouseMoved', 640, 450)
  await page.mouse('mouseReleased', 640, 450)
  const then = await pageBox(page)
  assert.ok(then.x < now.x - 30 && then.y < now.y - 30, 'the page moved')
  await chooseMenu(page, 'View', 'Fit page in window')
  await page.click('.stage-tools button[aria-label="Select"]')
})

step('add a text, move it and move the legend', async (page) => {
  await page.click('.stage-tools button', 'Add text')
  const box = await pageBox(page)
  await page.clickAt(box.x + box.width * 0.5, box.y + box.height * 0.75)
  await page.until('a text field', () => document.activeElement?.getAttribute('aria-label') === 'Text on the graph')
  await page.type('T = 25 °C')
  await page.press('Enter')
  await onGraph(page, 'T = 25 °C')
  const placeOf = (text) => page.run((wanted) => [...document.querySelectorAll('.desk-page text')].find((item) => item.textContent.includes(wanted)).getBoundingClientRect().toJSON(), text)
  for (const text of ['T = 25', 'Gel B']) {
    const old = await placeOf(text)
    const [x, y] = [old.x + old.width / 2, old.y + old.height / 2]
    await page.mouse('mousePressed', x, y)
    await page.mouse('mouseMoved', x + 40, y - 20)
    await page.mouse('mouseMoved', x + 80, y - 40)
    await page.mouse('mouseReleased', x + 80, y - 40)
    await page.until(`“${text}” moved`, (wanted, from) => [...document.querySelectorAll('.desk-page text')].find((item) => item.textContent.includes(wanted)).getBoundingClientRect().x > from + 50, text, old.x)
  }
  await page.picture('moved')
})

step('name, copy and delete a graph, and undo', async (page) => {
  await page.click('.item-tabs button', 'Name this graph')
  await page.fillIn('.item-name input', 'Three gels')
  await page.press('Enter')
  await page.see('Three gels', '.item-tab-list')
  await chooseMenu(page, 'Graph', 'Copy this graph')
  await page.see('Three gels copy', '.item-tab-list')
  await chooseMenu(page, 'Graph', 'Delete this graph')
  await page.until('one graph', () => !document.querySelector('.item-tab-list').innerText.includes('copy'))
  await page.press('Ctrl+z')
  await page.see('Three gels copy', '.item-tab-list')
  await page.press('Ctrl+k')
  await page.type('three gels')
  await page.see('Three gels', '.search-item')
  await page.press('Enter')
  await drawn(page)
})

step('graphs are saved and come back', async (page) => {
  await page.press('Ctrl+o')
  await page.click('button', 'tensile')
  await cellIs(page, 11, 2, '189')
  await page.click('.page-tabs button', 'Graph')
  await page.see('Three gels', '.item-tab-list')
  await drawn(page)
})

step('no error bars for groups with one measurement', async (page) => {
  await backToSheet(page)
  await importFile(page, 'strength.csv')
  await page.see('strength', '.sheet-toolbar')
  await newGraph(page, 'Column')
  await drawn(page)
  await openPane(page, 'Errors')
  await page.see('Columns show the mean of each group (n = 1).', '.panel')
  await page.picture('columns')
  await page.click('button', 'Cancel')
})

const examples = [
  ['Rubber', 'NR60', 'Line'],
  ['spectra', 'Raman', 'Line'],
  ['Penguin', 'penguins', 'Scatter'],
  ['gravitational', 'gw150914', 'Line'],
]
for (const [name, sheet, kind] of examples) {
  step(`a graph of the example ${name}`, async (page) => {
    await page.press('Ctrl+o')
    await page.click('button', name)
    await page.see(sheet, '.sheet-tabs')
    await page.click('.page-tabs button', 'Graph')
    await drawn(page)
    await page.see(kind, '.graph-kinds [aria-pressed=true]')
    await page.until('the small pictures', () => document.querySelectorAll('.graph-kinds canvas').length >= 3)
    await page.picture(`example-${name}`)
    await createGraph(page)
    for (const other of ['Histogram', 'Scatter', kind]) {
      await page.click('.stage-buttons button', other)
      await page.until(`a ${other}`, (wanted) => document.querySelector('.stage-buttons [aria-pressed=true]')?.getAttribute('aria-label') === wanted, other)
      await drawn(page)
      await page.picture(`${name}-${other}`)
    }
  })
}

step('means of groups with error bars and a caption', async (page) => {
  await page.press('Ctrl+o')
  await page.click('button', 'Penguin')
  await page.see('penguins', '.sheet-tabs')
  await page.click('.page-tabs button', 'Graph')
  await drawn(page)
  await page.click('.stage-buttons button', 'Column')
  await openPane(page, 'Errors')
  await page.see('Columns show the mean of each group. Error bars show the standard deviation (n = 68 to 151).', '.panel')
  await drawn(page)
  await page.picture('means')
})

step('every window size in light and dark', everySize)

runSteps()
