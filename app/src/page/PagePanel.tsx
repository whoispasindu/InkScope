import { memo } from 'react'
import type { DrawnPanel } from '../shared/engine.ts'
import { Figure } from '../shared/figure/Figure.tsx'
import type { FigureLayout } from '../shared/figure/figureLayout.ts'
import type { PointMm } from '../shared/figure/hitTest.ts'
import { round2 } from '../shared/figure/units.ts'
import { Icon } from '../shared/Icon.tsx'

/** Props for one panel slot on the page desk. */
export interface PagePanelProps {
  index: number
  panel: DrawnPanel
  layout: FigureLayout | null
  zoom: number
  selected: boolean
  dropTarget: boolean
  selectedKey: string | null
  mark: PointMm | null
  label: string
  onActivate: (index: number) => void
  onEscape: () => void
}

/** One panel box placed on the white page: its Figure, its problem sentence, or an empty dashed slot. */
export const PagePanel = memo(function PagePanel({
  index,
  panel,
  layout,
  zoom,
  selected,
  dropTarget,
  selectedKey,
  mark,
  label,
  onActivate,
  onEscape,
}: PagePanelProps) {
  const empty = !panel.graph
  const classes = `page-panel${empty ? ' empty' : ''}${selected ? ' chosen' : ''}${dropTarget ? ' drop' : ''}`

  return (
    <div
      role="button"
      tabIndex={0}
      data-panel={index}
      className={classes}
      style={{
        left: round2(panel.x * zoom),
        top: round2(panel.y * zoom),
        width: round2(panel.width * zoom),
        height: round2(panel.height * zoom),
      }}
      aria-pressed={selected}
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onActivate(index)
        } else if (event.key === 'Escape') {
          onEscape()
        }
      }}
    >
      {panel.settings && panel.drawing && layout ? (
        <Figure
          settings={panel.settings}
          drawing={panel.drawing}
          layout={layout}
          zoom={zoom}
          selectedKey={selected && layout.shown.length > 1 ? selectedKey : null}
          mark={mark}
        />
      ) : panel.problem ? (
        <div className="page-panel-msg" role="alert">
          {panel.problem}
        </div>
      ) : (
        <span className="page-panel-add">
          <Icon name="plus" />
          Add a graph
        </span>
      )}
    </div>
  )
})
