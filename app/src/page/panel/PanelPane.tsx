import { useApp } from '../../shared/app.ts'
import { dateText, formatNumber } from '../../shared/cells.ts'
import { Fold, MenuButton, Select, Switch, type MenuItem } from '../../shared/controls.tsx'
import type { DrawnAxis, GraphKind } from '../../shared/engine.ts'
import { canHaveLegend, curveStyle, isSpread } from '../../shared/figure/curves.ts'
import { round2 } from '../../shared/figure/units.ts'
import { kindInfo } from '../../shared/graphKinds.ts'
import { Icon } from '../../shared/Icon.tsx'
import { PANELS } from '../../shared/newFigure.ts'
import { whole } from '../../shared/text.ts'
import { panelTag } from '../layouts.ts'
import { usePage } from '../pageContext.ts'

/** A panel can show its graph as another kind, if that kind needs the same data. */
const SAME_DATA: readonly (readonly GraphKind[])[] = [['both', 'line', 'scatter'], ['box', 'violin', 'values']]

function axisRange(axis: DrawnAxis): string {
  const show = (value: number) =>
    axis.kind === 'date' ? dateText(value) : formatNumber(value)
  return `${show(axis.low)} to ${show(axis.high)}`
}

/** Panel tab of Page Details: chosen graph, display switches, numbers and place controls. */
export function PanelPane() {
  const { makeGraph } = useApp()
  const { project, figure, drawn, layout, place, editor, setPanelGraph, swapPanels, clearPanel, resetPanel } = usePage()

  const record = figure.panels[place]
  const graph = record?.graph ? (project.graphs.find((item) => item.id === record.graph) ?? null) : null
  const drawnPanel = drawn?.panels[place] ?? null
  const panelLayout = layout?.panels[place] ?? null
  const panelCount = PANELS[figure.layout]
  const head = `Panel ${panelTag(figure.letters, place)}`

  const graphItems: MenuItem[] = [
    ...project.graphs.map((item) => {
      const { icon, color } = kindInfo(item.kind)
      return {
        id: item.id,
        text: item.name,
        chosen: item.id === record?.graph,
        before: <Icon name={icon} size={16} color={color} />,
        run: () => setPanelGraph(place, item.id),
      }
    }),
    ...(project.tables[0]
      ? [
          {
            id: '__new__',
            text: 'New graph',
            before: <Icon name="plus" size={16} />,
            run: () => makeGraph({ table: project.tables[0].id }),
          },
        ]
      : []),
  ]

  const settings = editor?.settings ?? null
  const drawing = editor?.drawing ?? null
  const legend = settings !== null && canHaveLegend(settings)
  const drawnAs = graph && settings ? SAME_DATA.find((kinds) => kinds.includes(graph.kind) && kinds.includes(settings.kind)) : undefined

  const facts: [string, string][] = []
  if (drawnPanel && panelLayout && settings && drawing) {
    const shownCurves = drawing.curves.filter((curve) => curveStyle(settings, curve).show)
    const countText =
      shownCurves.length < drawing.curves.length
        ? `${shownCurves.length} of ${drawing.curves.length}`
        : String(shownCurves.length)
    const pointCount = drawing.bars
      ? drawing.bars.counts.reduce((sum, count) => sum + count, 0)
      : shownCurves.reduce((sum, curve) => sum + curve.points, 0)

    facts.push(['Panel size', `${round2(drawnPanel.width)} × ${round2(drawnPanel.height)} mm`])
    facts.push(['Data area', `${round2(panelLayout.plot.width)} × ${round2(panelLayout.plot.height)} mm`])
    if (drawing.x_axis.kind !== 'names') facts.push(['X axis', axisRange(drawing.x_axis)])
    facts.push(['Y axis', axisRange(drawing.y_axis)])
    if (drawing.right_axis) facts.push(['Right Y axis', axisRange(drawing.right_axis)])
    if (isSpread(settings.kind)) facts.push(['Groups', String(shownCurves.reduce((sum, curve) => sum + curve.groups.length, 0))])
    else facts.push([settings.kind === 'column' ? 'Columns' : 'Curves', countText])
    facts.push([settings.kind === 'histogram' ? 'Rows' : isSpread(settings.kind) ? 'Values' : 'Points', whole(pointCount)])
  }

  return (
    <>
      <Fold title={head}>
        <div className="rows">
          <div className="row">
            <span>Graph</span>
            <div className="page-menu-wrap">
              <MenuButton
                right
                className="box page-menu-btn"
                label={`Graph: ${graph ? graph.name : 'Choose'}`}
                items={graphItems}
              >
                <span className="cut">{graph ? graph.name : 'Choose'}</span>
                <Icon name="updown" size={16} />
              </MenuButton>
            </div>
          </div>

          {editor && settings && (
            <>
              {drawnAs && (
                <label className="row">
                  Drawn as
                  <Select
                    value={settings.kind}
                    options={drawnAs.map((kind) => [kind, kindInfo(kind).name] as const)}
                    label="Drawn as"
                    onChange={(kind) => editor.change({ kind })}
                  />
                </label>
              )}
              {legend && (
                <div className="row">
                  <span>Show legend</span>
                  <Switch on={settings.legend} label="Legend in this panel" onChange={(legend) => editor.change({ legend })} />
                </div>
              )}
              <div className="row">
                <span>Grid lines</span>
                <Switch on={settings.grid} label="Grid lines in this panel" onChange={(grid) => editor.change({ grid })} />
              </div>
            </>
          )}
        </div>
        <p className="hint">These changes stay on this page. The graph itself does not change.</p>
      </Fold>

      {facts.length > 0 && (
        <Fold title="Numbers">
          <div className="rows plot-stat-rows">
            {facts.map(([label, value]) => (
              <div key={label} className="row plot-stat-row">
                <span>{label}</span>
                <span className="value">{value}</span>
              </div>
            ))}
          </div>
        </Fold>
      )}

      {editor && (
        <Fold title="Place">
          <div className="rows">
            <div className="plot-pair">
              <button type="button" className="box plot-full-btn" disabled={place === 0} onClick={() => swapPanels(place, place - 1)}>
                Move back
              </button>
              <button
                type="button"
                className="box plot-full-btn"
                disabled={place >= panelCount - 1}
                onClick={() => swapPanels(place, place + 1)}
              >
                Move forward
              </button>
            </div>
            <button type="button" className="box plot-full-btn" onClick={() => clearPanel(place)}>
              Take off this page
            </button>
            {drawnPanel?.changed && (
              <button type="button" className="box plot-full-btn" onClick={() => resetPanel(place)}>
                Undo all changes in this panel
              </button>
            )}
          </div>
          <p className="hint">You can also drag one panel onto another to swap them.</p>
        </Fold>
      )}
    </>
  )
}
