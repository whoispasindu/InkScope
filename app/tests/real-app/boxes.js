/** Draws box and violin plots in the real app like a person, with the marks of a test that follow its report. */
import { cellIs, choose, chooseMenu, everySize, finalFigure, importFile, runSteps, seeIn, step } from './steps.js'

const openPane = (page, name) => page.click('.panel .plot-tabs button', name)
const drawn = (page) => page.until('a finished graph', () => Boolean(document.querySelector('.desk-page:not(.busy) canvas')))
const marksAre = (page, ...wanted) =>
  page.until(`the marks ${wanted.join(', ')}`, (texts) => {
    const found = [...document.querySelectorAll('.desk-page svg text')].map((text) => text.textContent).filter((text) => /^(\*+|n\.s\.|p [=<] [\d.]+)$/.test(text))
    return JSON.stringify(found.toSorted()) === texts
  }, JSON.stringify(wanted.toSorted()))
const useTest = (page, name) => page.click(`.test-card button[aria-label="Use ${name}"]`)
const showMarks = async (page, where) => {
  await chooseMenu(page, 'Analysis', 'Show in a graph, with marks')
  await page.click('.line-graphs button', where)
  await drawn(page)
}

step('a box plot from the sheet, as a small picture first', async (page) => {
  await page.see('Rubber tensile tests')
  await importFile(page, 'real/biology/penguins.csv')
  await cellIs(page, 1, 1, 'Adelie')
  await page.click('.page-tabs button', 'Graph')
  await page.until('the small pictures', () => document.querySelectorAll('.graph-kinds canvas').length >= 6)
  await page.click('.graph-kinds button', 'Box plot')
  await choose(page, 'Values', 'F(Y) · body_mass_g')
  await page.see('342', '.plot-stat-row')
  await drawn(page)
  await page.picture('new')
  await page.click('button.main', 'Create graph')
  await page.until('the saved graph', () => Boolean(document.querySelector('.stage-buttons')))
  await drawn(page)
})

step('how boxes and points are drawn', async (page) => {
  await openPane(page, 'Plot')
  await choose(page, 'Lines reach', '5 to 95 %')
  await choose(page, 'Show points', 'Outside the lines')
  await page.click('.panel [role=switch]', 'Show the mean')
  await drawn(page)
  await page.picture('mean')
  await openPane(page, 'Marks')
  await page.see('the 5th and the 95th percentile', '.plot-caption')
  await page.see('You cannot draw stars by hand', '.hint')
  await page.picture('no-marks')
})

step('marks come from a report, and change with its test', async (page) => {
  await page.click('.panel button', 'Compare these groups')
  await useTest(page, 'Welch’s ANOVA')
  await seeIn(page, 'Which groups differ', 'Games–Howell')
  await showMarks(page, 'Box plot from')
  await marksAre(page, 'n.s.', '***', '***')
  await openPane(page, 'Marks')
  await page.see('Welch’s ANOVA, then Games–Howell test', '.plot-caption')
  await page.picture('marks')
  await choose(page, 'Write', 'p values')
  await marksAre(page, 'p = 0.850', 'p < 0.001', 'p < 0.001')
  await choose(page, 'Write', 'Stars')
  await page.click('.panel [role=checkbox]', 'Show Adelie → Chinstrap')
  await marksAre(page, '***', '***')
  await page.click('.panel button', 'Open the report')
  await choose(page, 'Question', 'One group and a number')
  await page.click('.page-tabs button', 'Graph')
  await openPane(page, 'Marks')
  await page.see('The report compares other values than this graph shows', '.warning')
  await marksAre(page)
  await page.picture('no-fit')
})

step('a box tells its numbers, and a click on a mark opens its settings', async (page) => {
  await choose(page, 'Report', 'No marks')
  await openPane(page, 'Plot')
  await choose(page, 'Show points', 'None')
  await drawn(page)
  await page.press('Escape')
  const [x, y] = await page.run(() => {
    const { x, y, width, height } = document.querySelector('.desk-page').getBoundingClientRect()
    return [x + width * 0.84, y + height * 0.46]
  })
  await page.clickAt(x, y)
  await page.see('Q1 to Q3', '.graph-reader')
  await page.see('4700 to 5500', '.graph-reader')
  await page.picture('numbers')
  await page.press('ArrowLeft')
  await page.see('Chinstrap', '.graph-reader')
  await page.press('Escape')
})

step('two factors side by side, as violins', async (page) => {
  await openPane(page, 'Data')
  await choose(page, 'Plot type', 'Violin plot')
  await choose(page, 'Side by side', 'G(L) · sex')
  await page.see('female', '.plot-obj-curve')
  await drawn(page)
  await chooseMenu(page, 'Analysis', 'Compare groups')
  await useTest(page, 'Two-way ANOVA')
  await seeIn(page, 'Result', 'Type II')
  await showMarks(page, 'Box plot from')
  await marksAre(page, '***', '***', '***')
  await page.picture('violins')
  const [x, y] = await page.run(() => {
    const mark = [...document.querySelectorAll('.desk-page svg text')].find((text) => text.textContent === '***').getBoundingClientRect()
    return [mark.x + mark.width / 2, mark.y + mark.height * 0.6]
  })
  await page.clickAt(x, y)
  await page.see('Adelie, female → male', '.plot-mark-pair')
  await openPane(page, 'Plot')
  await choose(page, 'Inside', 'Three lines')
  await choose(page, 'Show points', 'Every value')
  await drawn(page)
  await page.picture('violin-lines')
})

step('the final figure has the same boxes and marks', async (page) => {
  await page.click('button.main', 'Export')
  await finalFigure(page)
  await page.picture('final')
  await page.click('button', 'Cancel')
  await drawn(page)
})

step('pairs from a report, in a new graph', async (page) => {
  await importFile(page, 'sleep.csv')
  await cellIs(page, 1, 1, 'P1')
  await chooseMenu(page, 'Analysis', 'Compare groups')
  await choose(page, 'Question', 'Two groups, in pairs')
  await useTest(page, 'Paired t-test')
  await showMarks(page, 'A new graph')
  await marksAre(page, '**')
  await openPane(page, 'Marks')
  await page.see('Paired t-test: ** p < 0.01.', '.plot-caption')
  await page.picture('pairs')
})

step('in every size of the window', everySize)

runSteps()
