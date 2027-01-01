import { useMemo } from 'react'
import { askEngine, type GraphSettings, type Table } from '../shared/engine.ts'
import { kindInfo } from '../shared/graphKinds.ts'
import { Icon } from '../shared/Icon.tsx'
import { chooseKind } from './chooseKind.ts'
import { calculatedPart, useGraph } from '../shared/graph/editor.ts'
import { CurvesOnly } from '../shared/figure/CurvesOnly.tsx'
import { useAnswer } from '../shared/useAnswer.ts'

/** Nine small pictures of a very large table would take too long. Then the cards show an icon. */
const MOST_CELLS = 2_000_000

/** The types of graph as cards, each with a small picture of the user's own data. */
export function KindCards() {
  const { kinds, settings, change, table } = useGraph()
  const small = table.rows * table.columns.length <= MOST_CELLS
  return (
    <div className="graph-kinds" role="group" aria-label="Graph type">
      {kinds.map((choice) => {
        const { name, use, icon, color } = kindInfo(choice.kind)
        const chosen = choice.kind === settings.kind
        return (
          <button key={choice.kind} aria-pressed={chosen} disabled={!choice.graph} onClick={() => chosen || chooseKind(choice, change)}>
            <span className="graph-thumb">
              {small && choice.graph ? <Thumb table={table} graph={choice.graph} /> : <Icon name={icon} size={26} color={color} />}
            </span>
            <strong>{name}</strong>
            <small className={choice.suggested ? 'suggested' : undefined}>{choice.graph ? (choice.suggested ? 'Suggested' : use) : choice.why}</small>
          </button>
        )
      })}
    </div>
  )
}

function Thumb({ table, graph }: { table: Table; graph: GraphSettings }) {
  const key = `${table.version} ${calculatedPart(graph)}`
  const { value } = useAnswer(key, async (signal) => ({ graph, drawing: await askEngine('draw_graph', { graph }, { signal }) }))
  // The look of a small picture is simple, so only a new drawing paints it again.
  return useMemo(() => value && <CurvesOnly settings={value.graph} drawing={value.drawing} />, [value])
}
