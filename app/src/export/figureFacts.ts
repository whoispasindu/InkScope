import { curveStyle, hasLine, isSpread, isXY } from '../shared/figure/curves.ts'
import type { FigureMarks } from '../shared/figure/pageLayout.ts'
import { PT, round2 } from '../shared/figure/units.ts'
import type { DrawnFigure } from '../shared/engine.ts'
import { paperSizeText, pixelSizeText } from './filesToMake.ts'

/** The numbers that journals ask for, as pairs of a title and a value. */
export function figureFacts(figure: DrawnFigure, marks: FigureMarks, dpi: number): [string, string][] {
  const graphs = figure.panels.flatMap(({ settings, drawing }) => (settings && drawing ? [{ settings, drawing }] : []))
  const texts = [...marks.texts, ...marks.panels.flatMap((panel) => [...panel.texts, ...(panel.legend?.texts ?? [])])]
  const lines = marks.panels.flatMap((panel) => [panel.frame, panel.grid, panel.marks]).filter((line) => line.ends.length).map((line) => line.width / PT)
  const colors = new Set<string>()
  for (const { settings, drawing } of graphs) {
    const styles = drawing.curves.map((curve) => curveStyle(settings, curve)).filter((style) => style.show)
    for (const style of styles) colors.add(style.color.toLowerCase())
    if (hasLine(settings.kind) || isSpread(settings.kind)) lines.push(...styles.map((style) => style.width))
    const { show, band, width } = settings.errors
    if (show !== 'none' && drawing.errors_from !== 'nothing' && !isSpread(settings.kind) && !(band && isXY(settings.kind))) lines.push(width)
  }
  const points = (values: number[]) => (values.length ? `${Math.round(Math.min(...values) * 10) / 10} pt` : '–')
  return [
    ['Size', paperSizeText(figure.width, figure.height)],
    ['Panels', String(graphs.length)],
    ['Font', figure.font],
    ['Text', `${figure.size} pt`],
    ['Smallest text', points(texts.map((text) => round2(text.size) / PT))],
    ['Thinnest line', points(lines)],
    ['Colors', String(colors.size)],
    [`Pixels at ${dpi} dpi`, pixelSizeText(figure.width, figure.height, dpi)],
  ]
}
