import { createContext, useContext } from 'react'
import { canHaveMarks } from '../figure/curves.ts'
import type { CurveStyle, DrawnCurve, Drawing, GraphChanges, GraphKind, GraphSettings, PageStyle, Table } from '../engine.ts'

export type Pane = 'data' | 'plot' | 'axes' | 'errors' | 'page'

/** A type of graph that is possible with the chosen columns, or the reason why it is not */
export interface KindChoice {
  kind: GraphKind
  graph: GraphSettings | null
  why: string
  suggested: boolean
}

/**
 * Everything the parts around a graph can use. A saved graph and a new one that is not in the project yet work the
 * same way: `change` sends a change, and the new settings come back here.
 */
export interface GraphEditor {
  name: string
  table: Table
  settings: GraphSettings
  /** What the engine calculated for these settings, or null while there is nothing to show */
  drawing: Drawing | null
  /** The drawing with the settings that belong to it, for the picture on the page */
  shown: { settings: GraphSettings; drawing: Drawing } | null
  /** Why there is no drawing: a sentence that says what to choose. Empty if all is well. */
  problem: string
  /** True while the engine calculates a new drawing. The old one stays until then. */
  busy: boolean
  /** IDs of the columns that can hold groups */
  groups: string[]
  kinds: KindChoice[]
  /** Changes some settings. Only the parts that change are needed. */
  change: (changes: GraphChanges) => void
  /** Changes the look of curves, by their keys. Only the parts that change are needed. */
  changeLooks: (looks: Record<string, Partial<CurveStyle>>) => void
  /** Gives several curves the same change. */
  changeCurves: (keys: string[], look: Partial<CurveStyle>) => void
  /** The curve that the panel shows, or null without a drawing */
  curve: DrawnCurve | null
  pickCurve: (key: string) => void
  pane: Pane
  /** Shows one page of the settings panel. */
  showPane: (pane: Pane) => void
  /** For a graph that is a panel of a page: the colors of that page. The data can only be changed in the graph itself. */
  onPage: PageStyle['colors'] | null
}

export const GraphContext = createContext<GraphEditor | null>(null)

export function useGraph(): GraphEditor {
  const editor = useContext(GraphContext)
  if (!editor) throw new Error('This part is used outside a graph.')
  return editor
}

const PARTS = ['errors', 'boxes', 'marks', 'x_axis', 'y_axis', 'right_axis', 'page'] as const

/** Puts changes into settings, as `with_changes` in the engine does. */
export function mergeChanges(settings: GraphSettings, changes: GraphChanges): GraphSettings {
  const next = { ...settings, ...changes } as GraphSettings
  for (const part of PARTS) Object.assign(next, { [part]: { ...settings[part], ...changes[part] } })
  const styles = { ...settings.styles }
  for (const [key, change] of Object.entries(changes.styles ?? {})) styles[key] = { ...styles[key], ...change } as CurveStyle
  return { ...next, styles }
}

/**
 * Only what the user changed is sent, never the whole look: an earlier change can still be on its way, and the old
 * look would undo it. Only a curve that has no saved look yet needs all of it.
 */
export function looksToSend(saved: Record<string, unknown>, drawing: Drawing | null, looks: Record<string, Partial<CurveStyle>>): GraphChanges['styles'] {
  return Object.fromEntries(Object.entries(looks).map(([key, look]) => [key, saved[key] ? look : { ...drawing?.curves.find((curve) => curve.key === key)?.style, ...look }]))
}

/** The settings that change the calculation. All others only change the look, so the drawing can stay. */
export function calculatedPart(settings: GraphSettings): string {
  const { kind, table, x, ys, right, group, second, same_x, offset, bins, bands, errors, boxes, marks, x_axis, y_axis, right_axis, excluded, fits, page } = settings
  const hidden = Object.keys(settings.styles).filter((key) => !settings.styles[key].show)
  const forMarks = canHaveMarks(kind) ? [second, boxes, marks, page.height, page.size] : [] // The axis makes room for marks.
  return JSON.stringify([kind, table, x, ys, right, group, same_x, offset, bins, bands, errors.show, x_axis, y_axis, right_axis, excluded, fits, hidden, forMarks])
}

/** Gives the range of an axis back to the engine. */
export const NO_RANGE = { low: null, high: null, step: null }
