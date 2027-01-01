import { useState } from 'react'
import { useApp } from '../shared/app.ts'
import { curveName, curveStyle, canHaveLegend } from '../shared/figure/curves.ts'
import { CurveKey } from '../shared/graph/CurveKey.tsx'
import { looksToSend } from '../shared/graph/editor.ts'
import '../shared/graph/panel/panel.css'
import { Icon } from '../shared/Icon.tsx'
import { PANELS } from '../shared/newFigure.ts'
import { SideList } from '../shared/project/SideList.tsx'
import { panelTag } from './layouts.ts'
import { usePage } from './pageContext.ts'

/** The panels and their curves, axes and legend, below the project tree. */
export function PageObjects({ onPick }: { onPick?: () => void }) {
  const { say } = useApp()
  const { project, figure, drawn, place, tab, curveKey, selectPanel, changePanel } = usePage()
  const [openFolds, setOpenFolds] = useState<Record<number, boolean>>({})

  const panelCount = PANELS[figure.layout]

  return (
    <SideList name="Object Manager">
      {Array.from({ length: panelCount }, (_, index) => {
        const record = figure.panels[index]
        const graph = record?.graph ? (project.graphs.find((item) => item.id === record.graph) ?? null) : null
        const drawnPanel = drawn?.panels[index] ?? null
        const panelSettings = drawnPanel?.settings ?? null
        const panelDrawing = drawnPanel?.drawing ?? null
        const tag = panelTag(figure.letters, index)
        const name = graph ? graph.name : 'Empty'
        const expanded = Boolean(panelDrawing && (openFolds[index] ?? index === place))
        const shownCount =
          panelSettings && panelDrawing
            ? panelDrawing.curves.filter((curve) => curveStyle(panelSettings, curve).show).length
            : 0

        const toggleCurve = (key: string, showing: boolean) => {
          if (showing && shownCount <= 1) {
            say('A graph needs at least one curve, so this one stays.')
            return
          }
          const saved = { ...graph?.styles, ...record.changes.styles }
          changePanel(index, { styles: looksToSend(saved, panelDrawing, { [key]: { show: !showing } }) })
        }

        return (
          <div key={index}>
            <div className="plot-obj-row">
              <button
                type="button"
                className="leaf page-obj-panel"
                aria-current={index === place ? 'true' : undefined}
                onClick={() => {
                  selectPanel(index, tab === 'page' ? 'panel' : tab)
                  onPick?.()
                }}
              >
                <b className="page-obj-tag">{tag}</b>
                <span className="cut" title={name}>
                  {name}
                </span>
              </button>
              {panelDrawing && (
                <button
                  type="button"
                  className="tool plot-obj-eye"
                  aria-expanded={expanded}
                  aria-label={`Parts of panel ${tag}`}
                  title="Show or hide the parts"
                  onClick={() => setOpenFolds((now) => ({ ...now, [index]: !expanded }))}
                >
                  <Icon name={expanded ? 'up' : 'down'} size={14} />
                </button>
              )}
            </div>

            {expanded && panelSettings && panelDrawing && (
              <div className="page-obj-parts">
                {panelDrawing.curves.map((curve) => {
                  const style = curveStyle(panelSettings, curve)
                  const label = curveName(panelSettings, curve)
                  return (
                    <div className="plot-obj-row" key={curve.key}>
                      <button
                        type="button"
                        className={style.show ? 'leaf plot-obj-curve' : 'leaf plot-obj-curve plot-obj-dim'}
                        aria-current={index === place && tab === 'plot' && curveKey === curve.key ? 'true' : undefined}
                        onClick={() => {
                          selectPanel(index, 'plot', curve.key)
                          onPick?.()
                        }}
                      >
                        <CurveKey kind={panelSettings.kind} style={style} />
                        <span className="cut" title={label}>
                          {label}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="tool plot-obj-eye"
                        aria-pressed={style.show}
                        aria-label={`Show ${label}`}
                        title="Show or hide"
                        onClick={() => toggleCurve(curve.key, style.show)}
                      >
                        <Icon name={style.show ? 'eye' : 'eyeOff'} size={16} />
                      </button>
                    </div>
                  )
                })}
                <button
                  type="button"
                  className="leaf plot-obj-part"
                  onClick={() => {
                    selectPanel(index, 'axes')
                    onPick?.()
                  }}
                >
                  <Icon name="axes" size={17} color="var(--text-sidebar)" />
                  Axes
                </button>
                {canHaveLegend(panelSettings) && (
                  <button
                    type="button"
                    className="leaf plot-obj-part"
                    onClick={() => {
                      selectPanel(index, 'plot')
                      onPick?.()
                    }}
                  >
                    <Icon name="legend" size={17} color="var(--text-sidebar)" />
                    Legend
                  </button>
                )}
              </div>
            )}
          </div>
        )
      })}
    </SideList>
  )
}
