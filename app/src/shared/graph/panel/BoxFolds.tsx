import { Fold, Select, Switch } from '../../controls.tsx'
import type { GraphSettings } from '../../engine.ts'
import { curveStyle } from '../../figure/curves.ts'
import { useGraph } from '../editor.ts'
import { LINE_WIDTHS, withCurrentOption } from './units.ts'

type Boxes = GraphSettings['boxes']

const REACH_OPTIONS: readonly (readonly [Boxes['reach'], string])[] = [['near', '1.5 × box'], ['all', 'All values'], ['most', '5 to 95 %']]
const INSIDE_OPTIONS: readonly (readonly [Boxes['inside'], string])[] = [['box', 'Small box'], ['lines', 'Three lines'], ['none', 'Nothing']]
const POINT_OPTIONS: readonly (readonly [Boxes['points'], string])[] = [['all', 'Every value'], ['outside', 'Outside the lines'], ['none', 'None']]
const WIDE_OPTIONS = [['40', 'Narrow'], ['60', 'Normal'], ['85', 'Wide']] as const
const SIZE_OPTIONS = [['1.5', '1.5 pt'], ['2', '2 pt'], ['3', '3 pt'], ['4', '4 pt']] as const

const NAMES = {
  box: { title: 'Box', hint: 'The box is the middle half of the values. The thick line is the median.' },
  violin: { title: 'Violin', hint: 'The violin is wide where many values are. It ends at the smallest and the largest value.' },
  values: { title: 'Groups', hint: 'The thick line is the median.' },
}

/** How the boxes, violins or values of all groups are drawn */
export function BoxFolds() {
  const { settings, drawing, curve, change, changeCurves } = useGraph()
  const { kind, boxes } = settings
  if (!drawing || !curve || (kind !== 'box' && kind !== 'violin' && kind !== 'values')) return null
  const { title, hint } = NAMES[kind]
  const { width, size } = curveStyle(settings, curve)
  const everywhere = drawing.curves.map((item) => item.key)
  const few = drawing.curves.some((item) => item.groups.some((group) => group.single))
  return (
    <>
      <Fold title={title}>
        <div className="rows">
          {kind === 'box' && (
            <label className="row">
              Lines reach
              <Select value={boxes.reach} options={REACH_OPTIONS} label="Lines reach" onChange={(reach) => change({ boxes: { reach } })} />
            </label>
          )}
          {kind === 'violin' && (
            <label className="row">
              Inside
              <Select value={boxes.inside} options={INSIDE_OPTIONS} label="Inside" onChange={(inside) => change({ boxes: { inside } })} />
            </label>
          )}
          <label className="row">
            Width
            <Select value={String(boxes.width)} options={withCurrentOption(WIDE_OPTIONS, boxes.width, (value) => `${value} %`)} label="Width of the groups" onChange={(value) => change({ boxes: { width: Number(value) } })} />
          </label>
          <label className="row">
            Line width
            <Select value={String(width)} options={withCurrentOption(LINE_WIDTHS, width, (value) => `${value} pt`)} label="Line width" onChange={(value) => changeCurves(everywhere, { width: Number(value) })} />
          </label>
          <div className="row">
            <span>Show the mean</span>
            <Switch on={boxes.mean} label="Show the mean" onChange={(mean) => change({ boxes: { mean } })} />
          </div>
        </div>
        <p className="hint">{hint}{few && kind !== 'values' ? ' Very small groups show every value and the median, without a box.' : ''}</p>
      </Fold>
      <Fold title="Points">
        <div className="rows">
          {kind !== 'values' && (
            <label className="row">
              Show
              <Select value={boxes.points} options={POINT_OPTIONS} label="Show points" onChange={(points) => change({ boxes: { points } })} />
            </label>
          )}
          <label className="row">
            Size
            <Select value={String(size)} options={withCurrentOption(SIZE_OPTIONS, size, (value) => `${value} pt`)} label="Point size" onChange={(value) => changeCurves(everywhere, { size: Number(value) })} />
          </label>
        </div>
      </Fold>
    </>
  )
}
