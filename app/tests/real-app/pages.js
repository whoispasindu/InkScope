/** Puts graphs on a page and saves them as files in the real app, like a person. */
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import { chooseMenu, everySize, runSteps, step } from './steps.js'

const drawn = (page, panels = 0) =>
  page.until(`a finished page with ${panels} graphs`, (count) => Boolean(document.querySelector('.page-paper:not(.busy)')) && document.querySelectorAll('.page-panel canvas').length >= count, panels)

step('the gravitational wave opens with its page', async (page) => {
  await page.see('Rubber tensile tests')
  await page.click('button', 'First gravitational wave')
  await page.see('gw150914-h1', '.sheet-tabs')
  await page.click('.sidebar button', 'GW150914')
  await drawn(page, 6)
  await page.picture('six-panels')
})

step('the export shows the final figure', async (page) => {
  await page.click('button.main', 'Export')
  await page.see('Figures to export')
  await page.until('the final figure', () => Boolean(document.querySelector('.export-picture')?.naturalWidth && !document.querySelector('.export-busy')))
  await page.see('Ready. GW150914 is 180 × 143 mm, with 8 pt text.')
  await page.picture('export')
})

step('every window size of the export', everySize)

runSteps()
