import type { DrawnFigure } from '../engine.ts'
import { joinWords } from '../text.ts'
import type { PageLayout } from './pageLayout.ts'

/** The part of a page in a journal that a figure can fill, in millimetres */
export const PAPER_HEIGHT = 230
/** A legend over so few points hides nothing important. */
const FEW_POINTS = 3

export interface PageCheck {
  what: 'empty' | 'problem' | 'text' | 'touching' | 'small' | 'legend' | 'high'
  text: string
  /** The places of the panels that the sentence is about */
  places: number[]
}

/** What a reader of the paper would notice. Used for a page and for a single graph. */
export function checkPage(figure: DrawnFigure, layout: PageLayout): PageCheck[] {
  const { panels } = figure
  const single = panels.length === 1
  const name = (place: number) => `panel ${panels[place].letter.replace(/[()]/g, '') || place + 1}`
  const where = (places: number[]) => (single ? 'this graph' : joinWords(places.map(name)))
  const found = (test: (place: number) => boolean) => panels.flatMap((_, place) => (test(place) ? [place] : []))
  const checks: PageCheck[] = []
  const add = (what: PageCheck['what'], places: number[], text: (words: string) => string) => {
    if (places.length) checks.push({ what, places, text: text(where(places)) })
  }

  const empty = found((place) => !panels[place].graph)
  if (empty.length < panels.length) {
    add('empty', empty, (words) => `${words.replace(/^p/, 'P')} ${empty.length === 1 ? 'is' : 'are'} empty. Add a graph, or choose a layout with fewer panels.`)
  }
  for (const place of found((i) => panels[i].problem !== '')) add('problem', [place], (words) => `Nothing can be drawn in ${words}. ${panels[place].problem}`)
  if (figure.size < 6) checks.push({ what: 'text', places: [], text: `Text is ${figure.size} pt. Many journals ask for 6 pt or more.` })
  add('touching', found((place) => layout.panels[place]?.warnings.crowded === true), (words) => `The names under the columns touch in ${words}.`)
  add('small', found((place) => layout.panels[place]?.warnings.tooSmall === true), (words) => `Little space is left for the data in ${words}.`)
  add('legend', found((place) => (layout.panels[place]?.warnings.legendCovers ?? 0) > FEW_POINTS), (words) => `The legend covers data in ${words}.`)
  if (figure.height > PAPER_HEIGHT) checks.push({ what: 'high', places: [], text: `The page is ${figure.height} mm high. Most journal pages have room for about ${PAPER_HEIGHT} mm.` })
  return checks
}
