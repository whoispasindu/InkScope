/** Compares groups in the real app like a person. All numbers are the same as in R 4.6.2 (`fixtures/r/`). */
import { cellIs, choose, chooseMenu, everySize, importFile, runSteps, seeIn, step } from './steps.js'

const use = (page, name) => page.click(`.test-card button[aria-label="Use ${name}"]`)
const noSection = (page, name) => page.until(`no section ${name}`, (wanted) => !document.querySelector(`.report-section[aria-label="${wanted}"]`), name)

step('a new comparison shows the checks and no result', async (page) => {
  await page.see('Rubber tensile tests')
  await importFile(page, 'real/biology/penguins.csv')
  await cellIs(page, 1, 1, 'Adelie')
  await chooseMenu(page, 'Analysis', 'Compare groups')
  await page.see('No test chosen yet', '.report-head')
  await seeIn(page, 'Choose a test', 'InkScope does not choose for you')
  await noSection(page, 'Result')
  await page.picture('no-test')
})

step('three groups with an ANOVA, its checks and all pairs', async (page) => {
  await choose(page, 'Values', 'F(Y) · body_mass_g')
  await use(page, 'One-way ANOVA')
  await seeIn(page, 'Result', 'Between the groups')
  await page.see('needs equal spreads', '.report-warning')
  await seeIn(page, 'What this test needs', 'The spreads differ')
  await page.picture('anova')
  await page.click('.report-warning button', 'Use Welch’s ANOVA')
  await seeIn(page, 'Which groups differ', 'Games–Howell')
  await seeIn(page, 'Which groups differ', 'Adelie → Gentoo')
  await page.picture('welch')
  await page.click('.report-section[aria-label="Which groups differ"] tbody button', 'Adelie → Gentoo')
  await page.see('Show the numbers', '.chart-point')
  await page.picture('pair')
})

step('the picture as a violin and as values', async (page) => {
  for (const look of ['Violin', 'Values']) {
    await page.click('.report-section[aria-label="Picture"] .segments button', look)
    await page.picture(look.toLowerCase())
  }
})

step('two factors', async (page) => {
  await choose(page, 'Question', 'Two factors')
  await page.see('needs values for every combination', '.report-warning')
  await choose(page, 'And by', 'G(L) · sex')
  await use(page, 'Two-way ANOVA')
  await seeIn(page, 'Result', 'Type II sums of squares')
  await page.see('One factor changes the effect of the other', '.report-warning')
  await page.picture('factors')
})

step('pairs of the same patients, by Student in 1908', async (page) => {
  await importFile(page, 'sleep.csv')
  await cellIs(page, 1, 1, 'P1')
  await chooseMenu(page, 'Analysis', 'Compare groups')
  await choose(page, 'Question', 'Two groups, in pairs')
  await use(page, 'Paired t-test')
  await seeIn(page, 'Result', 't(9) = 4.06')
  await seeIn(page, 'Result', 'p = 0.003')
  await page.picture('pairs')
  await choose(page, 'Question', 'One group and a number')
  await use(page, 'One-sample t-test')
  await page.picture('one')
})

step('in every size of the window', everySize)

runSteps()
