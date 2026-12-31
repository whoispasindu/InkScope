import { useApp } from '../shared/app.ts'
import { Dialog } from '../shared/controls.tsx'
import { askEngine } from '../shared/engine.ts'
import { freeName } from '../shared/freeName.ts'
import { kindInfo } from '../shared/graphKinds.ts'
import { Icon } from '../shared/Icon.tsx'
import { useAnswer } from '../shared/useAnswer.ts'
import { useReport } from './report.ts'

/** Chooses the graph that shows the fitted line. */
export function ShowLineDialog({ onClose }: { onClose: () => void }) {
  const { project, analysis, table } = useReport()
  const { change, showGraph } = useApp()
  const { value, problem } = useAnswer(JSON.stringify([analysis, table.version]), (signal) => askEngine('graphs_for_line', { analysis: analysis.id }, { signal }))

  const show = async (id: string, shown: boolean) => {
    const graph = project.graphs.find((item) => item.id === id)
    if (!graph || (!shown && !(await change('change_graph', { graph: id, changes: { fits: [...graph.fits, analysis.id] } })))) return
    showGraph(id)
  }
  const make = async () => {
    const made = value && (await change('add_graph', { name: freeName(analysis.name, project.graphs), graph: value.new }))
    if (made) showGraph(made.graph)
  }
  return (
    <Dialog title="Show the line in a graph" width={460} onClose={onClose}>
      <p className="dialog-text">The line follows this report. The caption of the graph gets the equation.</p>
      {problem && <p className="warning" role="alert">{problem}</p>}
      <div className="line-graphs">
        {value?.graphs.map(({ id, name, shown }) => {
          const graph = project.graphs.find((item) => item.id === id)
          const { icon, color } = kindInfo(graph?.kind ?? 'scatter')
          return (
            <button key={id} onClick={() => void show(id, shown)}>
              <Icon name={icon} color={color} />
              <span className="cut">{name}</span>
              <small>{shown ? 'Has this line. Open it' : 'Add the line'}</small>
            </button>
          )
        })}
        {value && <button onClick={() => void make()}><Icon name="plus" /><span className="cut">A new graph</span><small>The points and the line</small></button>}
      </div>
      <div className="foot"><button className="box big" onClick={onClose}>Cancel</button></div>
    </Dialog>
  )
}
