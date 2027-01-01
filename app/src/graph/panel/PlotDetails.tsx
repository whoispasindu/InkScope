import { MenuButton, Segments, type MenuItem } from '../../shared/controls.tsx'
import { Icon } from '../../shared/Icon.tsx'
import { CurveKey } from '../../shared/graph/CurveKey.tsx'
import { useGraph, type Pane } from '../../shared/graph/editor.ts'
import { AxesPane } from '../../shared/graph/panel/AxesPane.tsx'
import { DataPane } from './DataPane.tsx'
import { ErrorPane } from '../../shared/graph/panel/ErrorPane.tsx'
import { PagePane } from './PagePane.tsx'
import '../../shared/graph/panel/panel.css'
import { PlotPane } from '../../shared/graph/panel/PlotPane.tsx'
import type { GraphKind } from '../../shared/engine.ts'
import { curveName, curveStyle, isSpread } from '../../shared/figure/curves.ts'

const panesFor = (kind: GraphKind): readonly (readonly [Pane, string])[] => [
  ['data', 'Data'],
  ['plot', 'Plot'],
  ['axes', 'Axes'],
  ['errors', isSpread(kind) ? 'Marks' : 'Errors'],
  ['page', 'Page'],
]

/** The right settings panel of a graph: curve picker, pane tabs, and the active settings pane. */
export function PlotDetails() {
  const { settings, drawing, curve, pickCurve, pane, showPane } = useGraph()

  const pickerItems: MenuItem[] = drawing
    ? drawing.curves.map((item) => {
        const style = curveStyle(settings, item)
        const name = curveName(settings, item)
        return {
          id: item.key,
          text: name,
          before: <CurveKey kind={settings.kind} style={style} />,
          chosen: item.key === curve?.key,
          run: () => pickCurve(item.key),
        }
      })
    : []

  const currentStyle = curve ? curveStyle(settings, curve) : null
  const currentName = curve ? curveName(settings, curve) : ''

  return (
    <aside className="panel" aria-label="Plot details">
      <h2>Plot Details</h2>
      {drawing && curve && currentStyle && (
        <div className="plot-curve-pick">
          <MenuButton className="box plot-curve-btn" label="Choose curve" title={currentName} items={pickerItems}>
            <CurveKey kind={settings.kind} style={currentStyle} />
            <span className="cut">{currentName}</span>
            <Icon name="updown" size={16} />
          </MenuButton>
        </div>
      )}
      <div className="plot-tabs">
        <Segments value={pane} options={panesFor(settings.kind)} label="Settings for" onChange={showPane} />
      </div>
      <div className="plot-panel-scroll">
        {pane === 'data' && <DataPane />}
        {pane === 'page' && <PagePane />}
        {(pane === 'plot' || pane === 'axes' || pane === 'errors') &&
          (drawing ? (
            <>
              {pane === 'plot' && <PlotPane />}
              {pane === 'axes' && <AxesPane />}
              {pane === 'errors' && <ErrorPane />}
            </>
          ) : (
            <p className="plot-empty">Choose the columns on the Data tab first.</p>
          ))}
      </div>
    </aside>
  )
}
