import type { DrawnFigure, FinalFigure } from '../shared/engine.ts'
import { checkPage } from '../shared/figure/pageChecks.ts'
import type { PageLayout } from '../shared/figure/pageLayout.ts'
import { round2 } from '../shared/figure/units.ts'
import { pixelsOf, type DpiChoice, type FileTypeFlags } from './filesToMake.ts'

const LARGE_TIFF_MB = 100
const METRIC_EQUIVALENT_FONTS: readonly (readonly string[])[] = [
  ['Arial', 'Liberation Sans', 'Arimo'],
  ['Times New Roman', 'Liberation Serif', 'Tinos'],
]

/** Action that fixes or reveals an export check issue. */
export type ExportAction =
  | { id: 'show-figures'; text: string }
  | { id: 'use-pdf'; text: string }
  | { id: 'use-180'; text: string; figureId: string }
  | { id: 'show-name'; text: string; figureId: string }
  | { id: 'use-600-dpi'; text: string }
  | { id: 'use-white'; text: string }

/** One warning sentence shown in CheckBar, with an optional fix action id. */
export interface ExportCheckItem {
  text: string
  action?: ExportAction
}

/** Plain data about one ticked figure needed by exportChecks(). */
export interface CheckedFigure {
  id: string
  name: string
  /** Empty if the file name is good */
  nameError: string
  figure: DrawnFigure | null
  layout: PageLayout | null
  problem: string
}

/** Plain values passed into exportChecks(). */
export interface ExportChecksInput {
  ticked: readonly CheckedFigure[]
  types: FileTypeFlags
  dpi: DpiChoice
  transparent: boolean
  openId: string
  openFigure: DrawnFigure | null
  openFinal: FinalFigure | null
  pane: 'files' | 'figure'
  showLeft: boolean
  showRight: boolean
}

function sameFontWidths(wanted: string, used: string): boolean {
  return METRIC_EQUIVALENT_FONTS.some((group) => group.includes(wanted) && group.includes(used))
}

function lowerFirst(sentence: string): string {
  if (sentence.startsWith('Windows')) return sentence
  return sentence.replace(/^./, (first) => first.toLowerCase())
}

/** Runs all export checks and returns plain warning items with action ids for CheckBar. */
export function exportChecks(input: ExportChecksInput): ExportCheckItem[] {
  const items: ExportCheckItem[] = []
  const seen = new Set<string>()
  const add = (text: string, action?: ExportAction) => {
    if (seen.has(text)) return
    seen.add(text)
    items.push(action ? { text, action } : { text })
  }

  if (input.ticked.length === 0) {
    add('Tick at least one figure on the left.', input.showLeft ? undefined : { id: 'show-figures', text: 'Show the figures' })
  }

  const anyType = input.types.pdf || input.types.svg || input.types.png || input.types.tiff
  if (!anyType) {
    add('Choose at least one file type.', { id: 'use-pdf', text: 'Use PDF' })
  }

  const manyTicked = input.ticked.length > 1
  for (const entry of input.ticked) {
    const prefix = manyTicked ? `${entry.name}: ` : ''
    if (entry.problem) {
      add(`${prefix}${entry.problem}`)
      continue
    }
    if (entry.figure && entry.layout) {
      for (const check of checkPage(entry.figure, entry.layout)) {
        const wideHelps = (check.what === 'touching' || check.what === 'small' || check.what === 'legend') && entry.figure.width < 180
        add(`${prefix}${check.text}`, wideHelps ? { id: 'use-180', text: 'Use 180 mm width', figureId: entry.id } : undefined)
      }
    }
  }

  for (const entry of input.ticked) {
    if (entry.nameError) {
      const showingName = entry.id === input.openId && input.pane === 'files' && input.showRight
      add(`${entry.name}: ${lowerFirst(entry.nameError)}`, showingName ? undefined : { id: 'show-name', text: 'Show it', figureId: entry.id })
    }
  }

  if ((input.types.png || input.types.tiff) && input.dpi < 300) {
    add(`${input.dpi} dpi is fine for a screen, but it looks rough on paper.`, { id: 'use-600-dpi', text: 'Use 600 dpi' })
  }

  if (input.transparent && input.types.tiff) {
    add('Many programs show a transparent TIFF with a black background.', { id: 'use-white', text: 'Use white' })
  }

  if (input.types.tiff && input.ticked.length > 0) {
    const bytesPerPixel = input.transparent ? 4 : 3
    let maxMb = 0
    for (const entry of input.ticked) {
      if (!entry.figure) continue
      const mb = (pixelsOf(entry.figure.width, input.dpi) * pixelsOf(entry.figure.height, input.dpi) * bytesPerPixel) / 1e6
      if (mb > maxMb) maxMb = mb
    }
    if (maxMb > LARGE_TIFF_MB) {
      add(
        `A TIFF will hold about ${Math.round(maxMb)} MB of pixels before compression. Check the upload limit of your journal.`,
        input.dpi > 600 ? { id: 'use-600-dpi', text: 'Use 600 dpi' } : undefined,
      )
    }
  }

  if (input.openFinal && input.openFigure) {
    for (const cutText of input.openFinal.cut) {
      add(`“${cutText}” reaches over the edge of the page, so a part is cut off.`)
    }
    for (const sign of input.openFinal.missing) {
      add(`No font on this computer has the sign ${sign}. It will be an empty box in the file.`)
    }
    if (input.openFinal.font && input.openFinal.font !== input.openFigure.font) {
      const sameWidths = sameFontWidths(input.openFigure.font, input.openFinal.font)
      add(
        sameWidths
          ? `${input.openFigure.font} is not on this computer, so the file uses ${input.openFinal.font}, which has the same widths.`
          : `${input.openFigure.font} is not on this computer, so the file uses ${input.openFinal.font}.`,
      )
    }
  }

  return items
}

/** Ready summary shown in CheckBar when there are no warnings. */
export function exportGoodText(figure: DrawnFigure | null): string {
  if (!figure) return 'Ready.'
  return `Ready. ${figure.name} is ${round2(figure.width)} × ${round2(figure.height)} mm, with ${figure.size} pt text.`
}
