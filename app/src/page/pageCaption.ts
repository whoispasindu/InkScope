import type { DrawnFigure } from '../shared/engine.ts'
import { curveName, curveStyle } from '../shared/figure/curves.ts'
import { caption } from '../shared/graph/panel/caption.ts'
import { joinWords } from '../shared/text.ts'

/** Writes the automatic figure caption from all drawn panels of a page. */
export function pageCaption(figure: DrawnFigure): string {
  const entries = figure.panels.flatMap((panel, place) => {
    if (!panel.graph || !panel.settings || !panel.drawing) return []
    const { settings, drawing } = panel
    const shown = drawing.curves.filter((curve) => curveStyle(settings, curve).show)
    const curves = shown.length > 0 ? shown : drawing.curves
    const names = curves.map((curve) => curveName(settings, curve)).filter(Boolean)
    const tag = panel.letter.replace(/[()]/g, '') || String(place + 1)
    const part = names.length > 0 ? `(${tag}) ${panel.name}: ${joinWords(names)}.` : `(${tag}) ${panel.name}.`
    return [{ part, note: caption(settings, drawing) }]
  })
  if (entries.length === 0) return ''

  const head = `${figure.name.replace(/\.+$/, '')}.`
  const sameNote = entries.every((entry) => entry.note === entries[0].note)
  if (sameNote) {
    return `${head} ${entries.map((entry) => entry.part).join(' ')} ${entries[0].note}`
  }
  return `${head} ${entries.map((entry) => `${entry.part} ${entry.note}`).join(' ')}`
}
