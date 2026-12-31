import { useState } from 'react'
import { useApp, type NewGraph } from '../shared/app.ts'
import { askEngine, type GraphChanges, type GraphSettings, type Project, type Table } from '../shared/engine.ts'
import { kindInfo } from '../shared/graphKinds.ts'
import { freeName } from '../shared/freeName.ts'
import { GraphFrame } from './GraphFrame.tsx'
import { KindCards } from './KindCards.tsx'
import { useAnswer } from '../shared/useAnswer.ts'
import { useDraft } from './useDraft.ts'
import { useGraphEditor } from './useGraphEditor.ts'
import { isXY } from '../shared/figure/curves.ts'

/** The page where the type and the columns of a new graph are chosen. The engine suggests both. */
export function NewGraphScreen({ project, start }: { project: Project; start: NewGraph }) {
  const { say } = useApp()
  const table = project.tables.find((item) => item.id === start.table) ?? project.tables[0]
  const first = useAnswer(JSON.stringify(start), async (signal) => {
    const { graph } = await askEngine('suggest_graph', { table: table.id }, { signal })
    const wanted = start.ys?.length ? { ...graph, ys: start.ys, group: isXY(graph.kind) && start.ys.length > 1 ? '' : graph.group } : graph
    if (!start.kind || start.kind === wanted.kind) return wanted
    const choice = (await askEngine('graph_kinds', { graph: wanted }, { signal })).find((item) => item.kind === start.kind)
    if (choice?.graph) return choice.graph
    say(`${kindInfo(start.kind).name}: ${choice?.why}.`)
    return wanted
  })
  return first.value ? <Draft key={table.id} project={project} table={table} first={first.value} /> : <Waiting problem={first.problem} />
}

/** Mostly seen for a moment only. A table without numbers cannot be drawn, and this says so. */
function Waiting({ problem }: { problem: string }) {
  const { show } = useApp()
  return (
    <div className="screen">
      <div className="project-empty">
        <p role={problem ? 'alert' : 'status'}>{problem || 'Looking at your data…'}</p>
        {problem && <button className="main big" onClick={() => show('worksheet')}>Back to the worksheet</button>}
      </div>
    </div>
  )
}

function Draft({ project, table, first }: { project: Project; table: Table; first: GraphSettings }) {
  const { change, makeGraph, showGraph, show } = useApp()
  const draft = useDraft({ settings: first, name: '' })
  const [adding, setAdding] = useState(false)
  const name = draft.name || freeName(`${kindInfo(draft.settings.kind).name} from ${table.name}`, project.graphs)
  const editor = useGraphEditor({ name, table, settings: draft.settings, change: (changes: GraphChanges) => draft.change(changes), firstPane: 'data' })

  const create = async () => {
    setAdding(true)
    const made = await change('add_graph', { name, graph: draft.settings })
    setAdding(false)
    if (!made) return
    showGraph(made.graph)
  }
  return (
    <GraphFrame
      project={project}
      editor={editor}
      open={null}
      onRename={draft.rename}
      onNew={() => {}}
      onSheet={(id) => makeGraph({ table: id })}
      history={draft.history}
      action={
        <>
          <button className="box big" onClick={() => show(project.graphs.length ? 'graph' : 'worksheet')}>Cancel</button>
          <button className="main big" disabled={!editor.drawing || editor.busy || adding} onClick={() => void create()}>Create graph</button>
        </>
      }
      top={<KindCards />}
    />
  )
}
