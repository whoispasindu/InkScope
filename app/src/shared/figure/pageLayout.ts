import type { DrawnFigure, DrawnPanel } from '../engine.ts'
import { figureMargins, layoutFigure, type FigureLayout, type Margins } from './figureLayout.ts'
import { figureMarks, movedMarks, plainMark, type MarkText, type PanelMarks } from './figureMarks.ts'
import { PT, round2 } from './units.ts'

/** Below a panel whose X numbers are hidden, in millimetres */
const NO_NUMBERS = 1.6

export interface PageLayout {
  /** One for each panel of the page, or null for an empty one */
  panels: (FigureLayout | null)[]
  letters: MarkText[]
}

/** Everything that the engine needs to draw the final figure, in millimetres on the paper */
export interface FigureMarks {
  panels: ({ place: number } & PanelMarks)[]
  texts: MarkText[]
}

/** Lays out all panels of a page, or a single graph. */
export function layoutPage(figure: DrawnFigure): PageLayout {
  const own = figure.panels.map((panel) => panel.settings && panel.drawing && panelMargins(panel, figure.panels))
  const same = (index: number, side: keyof Margins, together: (other: DrawnPanel) => boolean) =>
    Math.max(...figure.panels.flatMap((other, i) => (own[i] && (i === index || together(other)) ? [own[i][side]] : [])))
  const size = round2(figure.size * PT)
  return {
    panels: figure.panels.map((panel, index) => {
      if (!own[index]) return null
      const { column, row, span } = panel
      const margins = figure.align
        ? {
            left: same(index, 'left', (other) => other.column === column),
            right: same(index, 'right', (other) => other.column + other.span === column + span),
            top: same(index, 'top', (other) => other.row === row),
            bottom: same(index, 'bottom', (other) => other.row === row),
          }
        : own[index]
      return layoutFigure(panel.settings!, panel.drawing!, { margins, hideX: panel.x_hidden })
    }),
    letters: figure.panels.flatMap((panel) =>
      panel.letter ? [plainMark(panel.letter, { x: panel.x, y: panel.y + size * 1.12, size: round2(size * 1.2), font: figure.font, bold: true })] : [],
    ),
  }
}

/** A panel that shares its X axis with the next one stands closer to it. */
function panelMargins(panel: DrawnPanel, all: DrawnPanel[]): Margins {
  const margins = figureMargins(panel.settings!, panel.drawing!)
  if (panel.x_hidden) margins.bottom = NO_NUMBERS
  if (panel.x_above) {
    const above = all.find((other) => other.column === panel.column && other.row === panel.row - 1)!
    margins.top = Math.max(0, NO_NUMBERS - (panel.y - above.y - above.height))
  }
  return margins
}

export function pageMarks(figure: DrawnFigure, layout: PageLayout): FigureMarks {
  return {
    panels: figure.panels.flatMap((panel, place) => {
      const own = layout.panels[place]
      return own ? [{ place, ...movedMarks(figureMarks(panel.settings!, panel.drawing!, own), panel.x, panel.y) }] : []
    }),
    texts: layout.letters,
  }
}
