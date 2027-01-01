import type { GraphKind } from './engine.ts'
import type { IconName } from './iconPaths.ts'

export interface KindInfo {
  kind: GraphKind
  name: string
  icon: IconName
  color: string
  use: string
}

/** Every type of graph with its name, icon and color, in the order of the buttons. */
export const GRAPH_KINDS: readonly KindInfo[] = [
  { kind: 'line', name: 'Line', icon: 'lines', color: 'var(--icon-blue)', use: 'Values that follow each other' },
  { kind: 'scatter', name: 'Scatter', icon: 'scatter', color: 'var(--icon-teal)', use: 'One symbol for each row' },
  { kind: 'both', name: 'Line and symbol', icon: 'both', color: 'var(--icon-blue)', use: 'A few measured points' },
  { kind: 'column', name: 'Column', icon: 'columns', color: 'var(--icon-orange)', use: 'The mean of each group' },
  { kind: 'box', name: 'Box plot', icon: 'box', color: 'var(--icon-purple)', use: 'Median and spread' },
  { kind: 'violin', name: 'Violin plot', icon: 'violin', color: 'var(--icon-purple)', use: 'Where the values are' },
  { kind: 'values', name: 'Every value', icon: 'values', color: 'var(--icon-purple)', use: 'For a few values' },
  { kind: 'histogram', name: 'Histogram', icon: 'histogram', color: 'var(--icon-orange)', use: 'How values are spread' },
  { kind: 'stacked', name: 'Stacked curves', icon: 'stacked', color: 'var(--icon-purple)', use: 'Curves one above another' },
]

export const kindInfo = (kind: GraphKind) => GRAPH_KINDS.find((item) => item.kind === kind)!
