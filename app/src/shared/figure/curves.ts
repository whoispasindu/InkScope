import type { CurveStyle, DrawnCurve, GraphKind, GraphSettings } from '../engine.ts'

/** Graphs with an X and a Y value for each point */
export const isXY = (kind: GraphKind) => kind !== 'column' && kind !== 'histogram' && !isSpread(kind)
/** Graphs that show how the values of each group are spread */
export const isSpread = (kind: GraphKind) => kind === 'box' || kind === 'violin' || kind === 'values'
export const canHaveMarks = (kind: GraphKind) => kind === 'column' || isSpread(kind)
/** In other graphs, the names are already on the X axis. */
export const canHaveLegend = ({ kind, second }: Pick<GraphSettings, 'kind' | 'second'>) => isXY(kind) || (isSpread(kind) && second !== '')
export const hasLine = (kind: GraphKind) => kind === 'line' || kind === 'both' || kind === 'stacked'
export const hasSymbol = (kind: GraphKind) => kind === 'scatter' || kind === 'both'

/** The look that the user chose, or the one that the engine gave it */
export const curveStyle = (settings: GraphSettings, curve: DrawnCurve): CurveStyle => settings.styles[curve.key] ?? curve.style
export const curveName = (settings: GraphSettings, curve: DrawnCurve) => curveStyle(settings, curve).name || curve.name
