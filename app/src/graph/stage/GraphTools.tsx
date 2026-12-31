import { useApp } from '../../shared/app.ts'
import { Icon, type IconName } from '../../shared/Icon.tsx'
import { useGraph, type Pane } from '../editor.ts'
import type { Stage, Tool } from './useStage.ts'
import { isXY } from '../curves.ts'

/** The buttons on the left of the page. */
export function GraphTools({ stage, onPane }: { stage: Stage; onPane: (pane: Pane) => void }) {
  const { say } = useApp()
  const { settings, change } = useGraph()
  const xy = isXY(settings.kind)

  const tool = (name: Tool, text: string, icon: IconName) => <ToolButton text={text} icon={icon} on={stage.tool === name} run={() => stage.choose(name)} />
  return (
    <div className="graph-tools" role="toolbar" aria-label="Graph tools" aria-orientation="vertical">
      {tool('pointer', 'Select', 'pointer')}
      {tool('pan', 'Move the page', 'hand')}
      {tool('reader', 'Read values', 'reader')}
      {tool('region', 'Zoom into the data', 'region')}
      <ToolButton text="Fit all data" icon="fit" run={stage.fitData} />
      <span />
      <ToolButton text="Zoom in" icon="zoomIn" run={() => stage.zoomBy(1.25)} />
      <ToolButton text="Zoom out" icon="zoomOut" run={() => stage.zoomBy(0.8)} />
      <span />
      {tool('text', 'Add text', 'text')}
      <ToolButton text="Grid lines" icon="gridLines" on={settings.grid} run={() => change({ grid: !settings.grid })} />
      <ToolButton
        text="Legend"
        icon="legend"
        on={xy && settings.legend}
        run={() => (xy ? change({ legend: !settings.legend }) : say(settings.kind === 'column' ? 'The names are already under the columns, so this graph needs no legend.' : 'This graph shows one thing, so it needs no legend.'))}
      />
      <span />
      <ToolButton text="Axes" icon="axes" run={() => onPane('axes')} />
      <ToolButton text="Error bars" icon="errorBars" run={() => onPane('errors')} />
    </div>
  )
}

function ToolButton({ text, icon, on, run }: { text: string; icon: IconName; on?: boolean; run: () => void }) {
  return (
    <button className="tool" title={text} aria-label={text} aria-pressed={on} onClick={run}>
      <Icon name={icon} />
    </button>
  )
}
