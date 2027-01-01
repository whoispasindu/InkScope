import { useState } from 'react'
import { GRAPH_ANALYSIS_KINDS } from '../../shared/analysisKinds.ts'
import { limitText } from '../../shared/analysisText.ts'
import { useApp } from '../../shared/app.ts'
import type { DrawnCurve, Kind } from '../../shared/engine.ts'
import { ExcludeDialog } from '../../shared/ExcludeDialog.tsx'
import { curveName } from '../../shared/figure/curves.ts'
import { useGraph } from '../../shared/graph/editor.ts'
import { Icon } from '../../shared/Icon.tsx'
import { curveAnalysis, type XPart } from '../curveAnalysis.ts'

/** The window beside a chosen part of a curve: what can be calculated from it, and what else can be done with it. */
export function PartWindow({ curve, part, left, top, onClose }: { curve: DrawnCurve; part: XPart; left: number; top: number; onClose: () => void }) {
  const { settings, drawing, table, change } = useGraph()
  const { change: send, makeAnalysis, say } = useApp()
  const [excluding, setExcluding] = useState(false)
  const kind = drawing!.x_axis.kind as Kind
  const column = table.columns.find((item) => item.id === curve.x_column)
  const range = `${column?.name || 'X'} from ${limitText(part.low, kind)} to ${limitText(part.high, kind)}${column?.unit ? ` ${column.unit}` : ''}`
  const name = curveName(settings, curve)
  // Of a long curve only some points are drawn, so the window cannot know the others.
  const complete = curve.row_id.length > 0 && curve.points === curve.x.length
  const cells = curve.row_id.filter((_, i) => curve.x[i] >= part.low && curve.x[i] <= part.high).map((row) => ({ row, column: curve.column }))
  if (excluding) {
    return (
      <ExcludeDialog
        title="Exclude these points?"
        text={`${name}, ${range}`}
        compare={complete && cells.length > 0 ? { name, analysis: curveAnalysis('statistics', settings, curve), key: curve.key, cells } : null}
        onExclude={async (reason) => {
          const done = await send('exclude_points', { analysis: curveAnalysis('highest', settings, curve, part), key: curve.key, reason })
          if (done) say('Excluded. Undo brings these points back.')
          return done
        }}
        onClose={onClose}
      />
    )
  }
  return (
    <div className="pop menu graph-part" role="group" aria-label="Chosen part" style={{ left, top }} onKeyDown={(event) => event.key === 'Escape' && onClose()}>
      <p><strong className="cut">{name}</strong>{range}</p>
      {GRAPH_ANALYSIS_KINDS.map(({ kind: analysis, name: text, icon }) => (
        <button key={analysis} onClick={() => void makeAnalysis(curveAnalysis(analysis, settings, curve, part))}>
          <span className="graph-part-kind"><Icon name={icon} color="var(--icon-purple)" />{text}</span>
        </button>
      ))}
      <hr />
      <button onClick={() => {
        change({ x_axis: { low: part.low, high: part.high, step: null } })
        onClose()
      }}>Show only this part</button>
      <button onClick={() => setExcluding(true)}>Exclude these points…</button>
      <button onClick={onClose}>Cancel</button>
    </div>
  )
}
