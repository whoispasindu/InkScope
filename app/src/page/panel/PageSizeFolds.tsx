import { useState } from 'react'
import { Fold, Select, Switch } from '../../shared/controls.tsx'
import { round2 } from '../../shared/figure/units.ts'
import { NumberField } from '../../shared/graph/panel/NumberField.tsx'
import { withCurrentOption } from '../../shared/graph/panel/units.ts'
import { PAPER_WIDTHS } from '../../shared/paper.ts'
import { LayoutPictures } from '../LayoutPictures.tsx'
import { usePage } from '../pageContext.ts'

const GAP_OPTIONS: readonly (readonly [string, string])[] = [
  ['2', '2 mm'],
  ['4', '4 mm'],
  ['6', '6 mm'],
  ['10', '10 mm'],
]

/** Layout, paper size and axis alignment folds of the Page tab. */
export function PageSizeFolds() {
  const { figure, drawn, size, changeFigure, chooseLayout, toggleShareX } = usePage()
  const [heightError, setHeightError] = useState('')
  const [prevHeight, setPrevHeight] = useState(figure.panel_height)
  if (prevHeight !== figure.panel_height) {
    setPrevHeight(figure.panel_height)
    setHeightError('')
  }

  const widthOptions = withCurrentOption(PAPER_WIDTHS, figure.width, (value) => `${value} mm`)
  const gapOptions = withCurrentOption(GAP_OPTIONS, figure.gap, (value) => `${value} mm`)

  const cannotShare = drawn !== null && !drawn.can_share_x && !figure.share_x
  const shared = drawn?.panels.some((panel) => panel.x_hidden) ?? false
  const shareHint = figure.share_x
    ? shared
      ? 'The upper panel uses the X axis of the panel below. Both now have the same range.'
      : 'No panels here can share an X axis. It needs two graphs with numbers on X, one above the other.'
    : cannotShare
      ? 'No panels here can share an X axis. It needs two graphs with numbers on X, one above the other.'
      : 'Sharing removes the X numbers between two panels, one above the other.'

  return (
    <>
      <Fold title="Layout">
        <LayoutPictures layout={figure.layout} onChange={chooseLayout} />
      </Fold>

      <Fold title="Size in the paper">
        <div className="rows">
          <label className="row">
            Width
            <Select
              value={String(figure.width)}
              options={widthOptions}
              label="Page width"
              onChange={(value) => changeFigure({ width: Number(value) })}
            />
          </label>
          <label className="row">
            Panel height
            <NumberField
              value={figure.panel_height}
              label="Panel height in millimetres"
              min={20}
              max={200}
              wrongText="Type a height from 20 to 200 mm."
              onChange={(value) => {
                if (value !== null) changeFigure({ panel_height: round2(value) })
              }}
              onError={setHeightError}
            />
          </label>
          <label className="row">
            Space between
            <Select
              value={String(figure.gap)}
              options={gapOptions}
              label="Space between panels"
              onChange={(value) => changeFigure({ gap: Number(value) })}
            />
          </label>
        </div>
        {heightError && (
          <p role="alert" className="warning">
            {heightError}
          </p>
        )}
        <p className="hint">Whole page {size.width} × {size.height} mm</p>
      </Fold>

      <Fold title="Line up">
        <div className="rows">
          <div className="row page-switch-row">
            <span>Line up the axes</span>
            <Switch on={figure.align} label="Line up the axes" onChange={(align) => changeFigure({ align })} />
          </div>
          <div className="row page-switch-row">
            <span>Share the X axis</span>
            <Switch on={figure.share_x} label="Share the X axis" off={cannotShare} onChange={toggleShareX} />
          </div>
        </div>
        <p className="hint">{shareHint}</p>
      </Fold>
    </>
  )
}
