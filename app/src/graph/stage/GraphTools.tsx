import { useApp } from '../../shared/app.ts'
import type { IconName } from '../../shared/iconPaths.ts'
import { ToolButton } from '../../shared/stage/ToolButton.tsx'
import { useGraph, type Pane } from '../../shared/graph/editor.ts'
import type { Stage, Tool } from './useStage.ts'
import { canHaveLegend, canHaveMarks, isSpread } from '../../shared/figure/curves.ts'

/** The buttons on the left of the page. */
export function GraphTools({ stage, onPane }: { stage: Stage; onPane: (pane: Pane) => void }) {
  const { say } = useApp()
  const { settings, change } = useGraph()
  const spread = isSpread(settings.kind)
  const canLegend = canHaveLegend(settings)

  const tool = (name: Tool, text: string, icon: IconName) => <ToolButton text={text} icon={icon} on={stage.tool === name} run={() => stage.choose(name)} />
  return (
    <div className="stage-tools" role="toolbar" aria-label="Graph tools" aria-orientation="vertical">
      {tool('pointer', 'Select', 'pointer')}
      {tool('pan', 'Move the page', 'hand')}
      {tool('reader', 'Read values', 'reader')}
      {tool('part', 'Select a part of the curve', 'part')}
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
        on={canLegend && settings.legend}
        run={() => (canLegend ? change({ legend: !settings.legend }) : say(canHaveMarks(settings.kind) ? 'The names are already under the groups, so this graph needs no legend.' : 'This graph shows one thing, so it needs no legend.'))}
      />
      <span />
      <ToolButton text="Axes" icon="axes" run={() => onPane('axes')} />
      <ToolButton text={spread ? 'Marks of a test' : 'Error bars'} icon={spread ? 'marks' : 'errorBars'} run={() => onPane('errors')} />
    </div>
  )
}
