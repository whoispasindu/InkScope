import { useState } from 'react'
import { curveName, curveStyle, isSpread } from '../shared/figure/curves.ts'
import { CurveKey } from '../shared/graph/CurveKey.tsx'
import { Icon } from '../shared/Icon.tsx'
import { SideList } from '../shared/project/SideList.tsx'
import { many } from '../shared/text.ts'
import { useExport } from './exportContext.ts'
import { dimensionsOf, paperSizeText } from './filesToMake.ts'
import { SaveIn } from './SaveIn.tsx'

interface FigureListProps {
  onPickFigure: (id: string) => void
  onHide: () => void
}

/** Left sidebar listing all figures to export, the read-only Object Manager of the open figure, and the destination folder. */
export function FigureList({ onPickFigure, onHide }: FigureListProps) {
  const { choices, prepared, open } = useExport()
  const openFigure = open?.figure ?? null
  const [openPanels, setOpenPanels] = useState<Record<string, boolean>>({})

  const filledPanels = openFigure ? openFigure.panels.filter((panel) => panel.settings && panel.drawing) : []
  const multiPanel = (openFigure?.panels.length ?? 0) > 1

  return (
    <nav className="sidebar" aria-label="Figures">
      <div className="sidebar-head">
        <h2>Figures to export</h2>
        <button type="button" className="tool" onClick={onHide} title="Hide the figures" aria-label="Hide the figures">
          <Icon name="leftPanel" />
        </button>
      </div>

      <div className="export-fig-list">
        {choices.items.map((item) => {
          const drawn = prepared[item.id]?.figure ?? null
          const size = dimensionsOf(item, choices.widthOf(item.id), drawn)
          const label = item.isPage && drawn ? many(drawn.panels.length, 'panel') : item.label
          const sub = `${label}, ${paperSizeText(size.width, size.height)}`
          const ticked = Boolean(choices.ticked[item.id])
          const active = item.id === choices.openId

          return (
            <div className="export-fig-row" key={item.id}>
              <button
                type="button"
                className="tick"
                role="checkbox"
                aria-checked={ticked}
                aria-label={`Export ${item.name}`}
                onClick={() => choices.toggleTicked(item.id)}
              >
                <Icon name="tick" size={13} />
              </button>
              <button
                type="button"
                className="leaf export-fig-btn"
                aria-current={active ? 'true' : undefined}
                onClick={() => onPickFigure(item.id)}
              >
                <Icon name={item.icon} color={item.color} />
                <span className="export-fig-meta">
                  <span className="cut" title={item.name}>
                    {item.name}
                  </span>
                  <span className="export-fig-sub cut" title={sub}>
                    {sub}
                  </span>
                </span>
              </button>
            </div>
          )
        })}
      </div>

      {openFigure && filledPanels.length > 0 && (
        <SideList name="Object Manager">
          {filledPanels.map((panel, index) => {
            const key = `${openFigure.id}:${index}`
            const expanded = openPanels[key] ?? index === 0
            const settings = panel.settings!
            const drawing = panel.drawing!
            const shownCount = drawing.curves.filter((curve) => curveStyle(settings, curve).show).length
            const countText = many(shownCount, settings.kind === 'column' ? 'column' : isSpread(settings.kind) ? 'group' : 'curve')

            return (
              <div key={key}>
                <button
                  type="button"
                  className="leaf export-obj-panel"
                  aria-expanded={expanded}
                  onClick={() => setOpenPanels((now) => ({ ...now, [key]: !expanded }))}
                >
                  {multiPanel && panel.letter && <b className="export-obj-tag">{panel.letter}</b>}
                  <span className="cut" title={panel.name}>
                    {panel.name}
                  </span>
                  <span className="export-obj-count">{countText}</span>
                  <Icon name={expanded ? 'up' : 'down'} size={14} />
                </button>
                {expanded &&
                  drawing.curves.map((curve) => {
                    const style = curveStyle(settings, curve)
                    const name = curveName(settings, curve)
                    return (
                      <div key={curve.key} className={style.show ? 'export-obj-curve' : 'export-obj-curve plot-obj-dim'}>
                        <CurveKey kind={settings.kind} style={style} />
                        <span className="cut" title={name}>
                          {name}
                        </span>
                      </div>
                    )
                  })}
              </div>
            )
          })}
        </SideList>
      )}

      <SaveIn />
    </nav>
  )
}
