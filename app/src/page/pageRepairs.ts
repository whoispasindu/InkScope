import type { Check } from '../shared/CheckBar.tsx'
import type { DrawnFigure, SavedFigure } from '../shared/engine.ts'
import { checkPage, PAPER_HEIGHT } from '../shared/figure/pageChecks.ts'
import type { PageLayout } from '../shared/figure/pageLayout.ts'
import { LAYOUTS } from './layouts.ts'
import type { PageActions } from './usePageActions.ts'

/** Turns the page checks into CheckBar items with one-click repair buttons. */
export function pageRepairs(figure: SavedFigure, drawn: DrawnFigure, layout: PageLayout, { changeFigure, chooseLayout, switchInPanels }: PageActions): Check[] {
  const rows = LAYOUTS[figure.layout].rows
  return checkPage(drawn, layout).map((item) => {
    const actions: NonNullable<Check['actions']> = []
    if (item.what === 'text') {
      actions.push({ text: 'Use 6 pt', run: () => changeFigure({ size: 6 }) })
    } else if (item.what === 'touching') {
      if (figure.size > 6) actions.push({ text: 'Smaller text', run: () => changeFigure({ size: figure.size - 1 }) })
      if (figure.width < 180) actions.push({ text: 'Use 180 mm width', run: () => changeFigure({ width: 180 }) })
      else if (figure.layout !== 'stack') actions.push({ text: 'Put panels one above the other', run: () => chooseLayout('stack') })
    } else if (item.what === 'small') {
      if (figure.width < 180) actions.push({ text: 'Use 180 mm width', run: () => changeFigure({ width: 180 }) })
      else actions.push({ text: 'Taller panels', run: () => changeFigure({ panel_height: Math.max(64, figure.panel_height) }) })
    } else if (item.what === 'legend') {
      actions.push({
        text: item.places.length === 1 ? 'Hide this legend' : 'Hide these legends',
        run: () => switchInPanels(item.places, { legend: false }),
      })
    } else if (item.what === 'high') {
      const target = Math.max(25, Math.floor((PAPER_HEIGHT - figure.gap * (rows - 1)) / rows))
      actions.push({ text: `Use ${target} mm panels`, run: () => changeFigure({ panel_height: target }) })
    }
    return { text: item.text, actions }
  })
}
