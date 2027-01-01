import { useApp } from '../shared/app.ts'
import type { Graph, GraphChanges, GraphSettings, Project } from '../shared/engine.ts'
import { useOpenSheet } from '../shared/sheet/useOpenSheet.ts'
import { freeName } from '../shared/freeName.ts'
import { GraphFrame } from './GraphFrame.tsx'
import { NewGraphScreen } from './NewGraphScreen.tsx'
import { PlotButtons } from './PlotButtons.tsx'
import { useGraphEditor } from './useGraphEditor.ts'

/** The page of a graph that is in the project. */
export function GraphScreen({ project }: { project: Project }) {
  const { openGraph } = useApp()
  const graph = project.graphs.find((item) => item.id === openGraph) ?? project.graphs.at(-1)
  // After an undo the last graph can be gone. Then a new one can be made.
  return graph ? <SavedGraph key={graph.id} project={project} graph={graph} /> : <NewGraphScreen project={project} start={{ table: project.tables[0].id }} />
}

function SavedGraph({ project, graph }: { project: Project; graph: Graph }) {
  const { change, makeGraph, say, showGraph, linkToPaper } = useApp()
  const openSheet = useOpenSheet()
  const { id, name, ...settings } = graph
  const table = project.tables.find((item) => item.id === graph.table)!
  const send = (changes: GraphChanges) => void change('change_graph', { graph: id, changes })
  const editor = useGraphEditor({ name, table, settings: settings as GraphSettings, change: send })

  const remove = async () => {
    if (await change('remove_graph', { graph: id })) say(`“${name}” is deleted. Undo brings it back.`)
  }
  const copy = async () => {
    const made = await change('add_graph', { name: freeName(`${name} copy`, project.graphs), graph: settings as GraphSettings })
    if (made) showGraph(made.graph)
  }
  return (
    <GraphFrame
      project={project}
      editor={editor}
      open={id}
      onRename={(next) => send({ name: next })}
      onNew={() => makeGraph({ table: table.id })}
      onSheet={(sheet) => {
        const target = project.tables.find((item) => item.id === sheet)
        if (target) openSheet(target)
      }}
      items={[
        { text: 'New graph', run: () => makeGraph({ table: table.id }) },
        { text: 'Copy this graph', run: () => void copy() },
        { text: 'Delete this graph', run: () => void remove() },
        { text: 'Link to the paper', run: () => linkToPaper({ figure: graph.id }) },
      ]}
      bottom={<PlotButtons />}
    />
  )
}
