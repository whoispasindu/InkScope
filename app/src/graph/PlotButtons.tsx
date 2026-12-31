import { kindInfo } from '../shared/graphKinds.ts'
import { Icon } from '../shared/Icon.tsx'
import { chooseKind } from './chooseKind.ts'
import { useGraph } from '../shared/graph/editor.ts'
import { hasLine } from '../shared/figure/curves.ts'

/** The types of graph below the page, with one click each. */
export function PlotButtons() {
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
      <span className="project-space" />
      <span className="cut">{name}</span>
    </div>
  )
}
