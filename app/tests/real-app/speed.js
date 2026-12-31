/**
 * Measures how fast the real app answers. Run it with `pnpm test:speed <project folder>`, best with a project of
 * millions of rows. It changes one cell and takes the change back. Every answer to a click should take less than 100 ms.
 */
import { app } from 'electron'
import { answerDialog, startApp } from './driver.js'

const folder = process.argv.at(-1)

/** Runs `act` and returns the time until `done` is true in the page and the page is drawn. */
async function time(name, page, act, done, ...values) {
  const watching = page.run(
    async (isDone, given) => {
      window.speedStart = 0
      const first = () => (window.speedStart ||= performance.now())
      for (const kind of ['mousedown', 'keydown', 'wheel']) window.addEventListener(kind, first, { capture: true, once: true })
      window.speedReady = true
      const end = performance.now() + 6_000
      while (!window.speedStart || !isDone(...given)) {
        if (performance.now() > end) return -1
        await new Promise((next) => setTimeout(next, 1))
      }
      return Math.round(performance.now() - window.speedStart)
    },
    done,
    values,
  )
  await page.until('the stopwatch', () => window.speedReady)
  await act()
  const taken = await watching
  await page.run(() => void (window.speedReady = false))
  console.log(`${String(taken).padStart(6)} ms  ${name}`)
}

const activeCell = (row) => document.querySelector('.sheet-row-head.chosen')?.innerText.replaceAll(',', '') === String(row) && document.querySelector('#active-cell')?.innerText !== ''
const filled = () => {
  const cells = [...document.querySelectorAll('.sheet-cell')]
  return cells.length > 0 && cells.every((item) => item.innerText !== '')
}
const noted = (words) => document.querySelector('.status-bar').innerText.includes(words)

async function main() {
  const { page } = await startApp()
  await page.see('Recent projects')
  answerDialog(folder)
  const opened = Date.now()
  await page.press('Ctrl+o')
  await page.until('cells', filled)
  console.log(`${String(Date.now() - opened).padStart(6)} ms  open the project`)
  console.log(`           ${(await page.text('.status-bar')).split('\n')[1]}`)
  const cell = (row) => page.middleOf(`.sheet-row[aria-rowindex="${row}"] [aria-colindex="2"]`)

  const { x, y } = await cell(5)
  await time('click a cell', page, () => page.clickAt(x, y), activeCell, 5)
  await time('press an arrow key', page, () => page.press('ArrowDown'), activeCell, 6)
  await time('one turn of the wheel', page, () => page.wheel(x, y, 300), filled)
  const rows = await page.run(() => Number(document.querySelector('.sheet-grid').getAttribute('aria-rowcount')) - 5)
  await time('jump to the last row', page, () => page.press('Ctrl+ArrowDown'), activeCell, rows)
  await time('jump to the first row', page, () => page.press('Ctrl+ArrowUp'), activeCell, 1)

  const frames = page.run(async () => {
    const box = document.querySelector('.sheet-grid')
    const gaps = []
    let last = performance.now()
    let empty = 0
    for (let i = 1; i <= 120; i++) {
      box.scrollTop = (box.scrollHeight * i) / 125
      await new Promise((next) => setTimeout(next, 16))
      const now = performance.now()
      gaps.push(now - last)
      last = now
      if ([...document.querySelectorAll('.sheet-cell')].every((item) => !item.innerText)) empty++
    }
    gaps.sort((a, b) => a - b)
    const stopped = performance.now()
    while (![...document.querySelectorAll('.sheet-cell')].every((item) => item.innerText)) await new Promise((next) => setTimeout(next, 1))
    return { middle: Math.round(gaps[60]), slowest: Math.round(gaps.at(-1)), empty, after: Math.round(performance.now() - stopped) }
  })
  const drag = await frames
  console.log(`${String(drag.middle).padStart(6)} ms  between two steps while dragging the scroll bar through all rows (slowest ${drag.slowest} ms)`)
  console.log(`${String(drag.after).padStart(6)} ms  until all cells are there after the drag stops`)

  await page.press('Ctrl+Home')
  const head = await page.middleOf('.sheet-letters [aria-colindex="2"]')
  await time('statistics of a whole column', page, () => page.clickAt(head.x, head.y), noted, 'Mean')
  const first = await cell(3)
  await time('click a cell while the statistics still run', page, async () => {
    void page.clickAt(head.x, head.y)
    await page.clickAt(first.x, first.y)
  }, activeCell, 3)
  await time('edit a cell', page, async () => {
    await page.press('7')
    await page.press('Enter')
  }, () => document.querySelector('.sheet-row[aria-rowindex="3"] [aria-colindex="2"]').innerText === '7')
  await time('undo', page, () => page.press('Ctrl+z'), () => document.querySelector('.sheet-row[aria-rowindex="3"] [aria-colindex="2"]').innerText !== '7')
  console.log(`${String(process.getProcessMemoryInfo ? Math.round(app.getAppMetrics().reduce((sum, item) => sum + item.memory.workingSetSize, 0) / 1024) : 0).padStart(6)} MB  memory of the window, without the engine`)
}
main().catch((error) => console.log(error)).finally(() => app.quit())
setTimeout(() => process.exit(3), 60_000).unref()
