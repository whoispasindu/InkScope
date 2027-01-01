import type { CurveStyle, GraphKind } from '../engine.ts'
import { symbolPath } from '../figure/symbols.ts'
import { hasLine, hasSymbol, isSpread, isXY } from '../figure/curves.ts'
import { LIGHT } from '../figure/paintGroups.ts'

const KEY_DASH: Record<CurveStyle['dash'], string | undefined> = {
  solid: undefined,
  dashed: '6 3',
  dotted: '2 3',
}

/** Small 26 × 14 px sample showing a curve's line, symbol or bar. */
export function CurveKey({ kind, style }: { kind: GraphKind; style: CurveStyle }) {
  const xy = isXY(kind)
  return (
    <svg className="plot-key" width={26} height={14} viewBox="0 0 26 14" aria-hidden="true">
      {!xy && <path d="M6 2h14v10H6z" fill={style.color} {...(isSpread(kind) && { fillOpacity: LIGHT, stroke: style.color, strokeWidth: 1.6 })} />}
      {xy && hasLine(kind) && (
        <path d="M1 7h24" fill="none" stroke={style.color} strokeWidth={2} strokeDasharray={KEY_DASH[style.dash]} />
      )}
      {xy && hasSymbol(kind) && (
        <path
          d={symbolPath(style.shape, 13, 7, 3.9)}
          fill={style.hollow ? '#ffffff' : style.color}
          stroke={style.color}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}
