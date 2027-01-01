import { MenuButton, Segments, type MenuItem } from '../../shared/controls.tsx'
import { curveName, curveStyle, isSpread } from '../../shared/figure/curves.ts'
import { CurveKey } from '../../shared/graph/CurveKey.tsx'
import { AxesPane } from '../../shared/graph/panel/AxesPane.tsx'
import { ErrorPane } from '../../shared/graph/panel/ErrorPane.tsx'
import { PlotPane } from '../../shared/graph/panel/PlotPane.tsx'
import '../../shared/graph/panel/panel.css'
import { Icon } from '../../shared/Icon.tsx'
import { bareTag } from '../layouts.ts'
import { usePage } from '../pageContext.ts'
import type { PageTab } from '../usePageChoice.ts'
import { CaptionFold } from './CaptionFold.tsx'
import { PageSizeFolds } from './PageSizeFolds.tsx'
import { PanelPane } from './PanelPane.tsx'
import { StyleFold } from './StyleFold.tsx'

const EMPTY_PANEL_TEXT = 'This panel is empty. Add a graph to it first.'

/** The right settings panel of a multi-graph page: curve picker, four tabs and their folds. */
export function PageDetails() {
  const { figure, place, tab, setTab, editor } = usePage()

  const tabs: readonly (readonly [PageTab, string])[] = [
    ['page', 'Page'],
    ['panel', `Panel ${bareTag(figure.letters, place)}`],
    ['plot', 'Plot'],
    ['axes', 'Axes'],
  ]

  const drawing = editor?.drawing ?? null
  const settings = editor?.settings ?? null
  const curve = editor?.curve ?? null
  const currentStyle = settings && curve ? curveStyle(settings, curve) : null
  const currentName = settings && curve ? curveName(settings, curve) : ''

  const pickerItems: MenuItem[] =
    editor && settings && drawing
      ? drawing.curves.map((item) => {
          const style = curveStyle(settings, item)
          const name = curveName(settings, item)
          return {
            id: item.key,
            text: name,
            before: <CurveKey kind={settings.kind} style={style} />,
            chosen: item.key === curve?.key,
            run: () => editor.pickCurve(item.key),
          }
        })
      : []

  const showErrors =
    drawing !== null &&
    settings !== null &&
    (isSpread(settings.kind) || (drawing.errors_from !== 'nothing' && settings.kind !== 'histogram' && settings.kind !== 'stacked'))

  return (
    <aside className="panel" aria-label="Page details">
      <h2>Page Details</h2>
      {tab === 'plot' && settings && drawing && curve && currentStyle && (
        <div className="plot-curve-pick">
          <MenuButton className="box plot-curve-btn" label="Choose curve" title={currentName} items={pickerItems}>
            <CurveKey kind={settings.kind} style={currentStyle} />
            <span className="cut">{currentName}</span>
            <Icon name="updown" size={16} />
          </MenuButton>
        </div>
      )}
      <div className="plot-tabs">
        <Segments value={tab} options={tabs} label="Settings for" onChange={setTab} />
      </div>
      <div className="plot-panel-scroll">
        {tab === 'page' && (
          <>
            <PageSizeFolds />
            <StyleFold />
            <CaptionFold />
          </>
        )}
        {tab === 'panel' && <PanelPane />}
        {tab === 'plot' &&
          (editor && drawing ? (
            <>
              <PlotPane />
              {showErrors && <ErrorPane />}
            </>
          ) : (
            <p className="plot-empty">{editor?.problem || EMPTY_PANEL_TEXT}</p>
          ))}
        {tab === 'axes' &&
          (editor && drawing ? <AxesPane /> : <p className="plot-empty">{editor?.problem || EMPTY_PANEL_TEXT}</p>)}
      </div>
    </aside>
  )
}
