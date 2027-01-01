import { useApp } from '../app.ts'
import { Icon } from '../Icon.tsx'
import { SideList } from '../project/SideList.tsx'
import { CurveKey } from './CurveKey.tsx'
import { useGraph } from './editor.ts'
import './panel/panel.css'
import { curveName, curveStyle, canHaveLegend } from '../figure/curves.ts'

/** The curves, axes and legend of the open graph, below the project tree. */
export function ObjectManager({ onPick }: { onPick?: () => void }) {
  const { say } = useApp()
  const { settings, drawing, curve, pickCurve, changeCurves, pane, showPane } = useGraph()

  if (!drawing) return null

  const shownCount = drawing.curves.filter((item) => curveStyle(settings, item).show).length

  return (
    <SideList name="Object Manager">
      {drawing.curves.map((item) => {
        const style = curveStyle(settings, item)
        const name = curveName(settings, item)
        return (
          <div className="plot-obj-row" key={item.key}>
            <button
              type="button"
              className={style.show ? 'leaf plot-obj-curve' : 'leaf plot-obj-curve plot-obj-dim'}
              aria-current={curve?.key === item.key ? 'true' : undefined}
              onClick={() => {
                pickCurve(item.key)
                if (pane === 'axes' || pane === 'page') showPane('plot')
                onPick?.()
              }}
            >
              <CurveKey kind={settings.kind} style={style} />
              <span className="cut" title={name}>
                {name}
              </span>
            </button>
            <button
              type="button"
              className="tool plot-obj-eye"
              aria-pressed={style.show}
              aria-label={`Show ${name}`}
              title="Show or hide"
              onClick={() => {
                if (style.show && shownCount <= 1) {
                  say('A graph needs at least one curve, so this one stays.')
                  return
                }
                changeCurves([item.key], { show: !style.show })
              }}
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
          showPane('axes')
          onPick?.()
        }}
      >
        <Icon name="axes" size={17} color="var(--text-sidebar)" />
        Axes
      </button>
      {canHaveLegend(settings) && (
        <button
          type="button"
          className="leaf plot-obj-part"
          onClick={() => {
            showPane('plot')
            onPick?.()
          }}
        >
          <Icon name="legend" size={17} color="var(--text-sidebar)" />
          Legend
        </button>
      )}
    </SideList>
  )
}
