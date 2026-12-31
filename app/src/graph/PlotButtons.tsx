import { GRAPH_ANALYSIS_KINDS } from '../shared/analysisKinds.ts'
import { useApp } from '../shared/app.ts'
import { kindInfo } from '../shared/graphKinds.ts'
import { Icon } from '../shared/Icon.tsx'
import { chooseKind } from './chooseKind.ts'
import { curveAnalysis } from './curveAnalysis.ts'
import { useGraph } from '../shared/graph/editor.ts'
import { hasLine } from '../shared/figure/curves.ts'

/** The types of graph and the kinds of analysis below the page, with one click each. */
export function PlotButtons() {
  const { makeAnalysis } = useApp()
  const { kinds, settings, change, name } = useGraph()
  const lines = hasLine(settings.kind)
  return (
    <div className="stage-buttons">
      {kinds.map((choice) => {
        const { name: kind, icon, color } = kindInfo(choice.kind)
        const text = choice.graph ? kind : `${kind}. ${choice.why}`
        return (
          <button key={choice.kind} className="tool" title={text} aria-label={text} disabled={!choice.graph} aria-pressed={choice.kind === settings.kind} onClick={() => chooseKind(choice, change)}>
            <Icon name={icon} color={color} />
          </button>
        )
      })}
      <span className="project-line" />
      {([['step', 'Step line'], ['smooth', 'Smooth line']] as const).map(([connect, text]) => (
        <button key={connect} className="tool" title={text} aria-label={text} disabled={!lines} aria-pressed={lines && settings.connect === connect} onClick={() => change({ connect: settings.connect === connect ? 'straight' : connect })}>
          <Icon name={connect} color="var(--icon-blue)" />
        </button>
      ))}
      <span className="project-line" />
      {GRAPH_ANALYSIS_KINDS.map(({ kind, name: text, icon }) => (
        <button key={kind} className="tool" title={text} aria-label={text} onClick={() => void makeAnalysis(curveAnalysis(kind, settings))}>
          <Icon name={icon} color="var(--icon-purple)" />
        </button>
      ))}
      <span className="project-space" />
      <span className="cut">{name}</span>
    </div>
  )
}
