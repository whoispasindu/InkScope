import { useState } from 'react'
import { useApp } from '../../shared/app.ts'
import { Fold, Select } from '../../shared/controls.tsx'
import { askEngine } from '../../shared/engine.ts'
import { useGraph } from '../../shared/graph/editor.ts'
import { round2 } from '../../shared/figure/units.ts'
import { NumberField } from '../../shared/graph/panel/NumberField.tsx'
import { withCurrentOption } from '../../shared/graph/panel/units.ts'
import { FONTS, PAPER_WIDTHS, TEXT_SIZES } from '../../shared/paper.ts'

type WidthPreset = '85' | '120' | '180' | 'own'

const WIDTH_PRESETS: readonly (readonly [WidthPreset, string])[] = [...PAPER_WIDTHS, ['own', 'Other']]
const PRESET_HEIGHT: Record<Exclude<WidthPreset, 'own'>, number> = { '85': 65, '120': 84, '180': 110 }

/** Page tab of Plot Details: size on paper, font and text size, and color/B&W presets. */
export function PagePane() {
  const { attempt } = useApp()
  const { settings, drawing, change, changeLooks } = useGraph()
  const [sizeError, setSizeError] = useState('')
  const sizeKey = `${settings.page.width}\0${settings.page.height}`
  const [prevSizeKey, setPrevSizeKey] = useState(sizeKey)
  if (prevSizeKey !== sizeKey) {
    setPrevSizeKey(sizeKey)
    setSizeError('')
  }

  const preset: WidthPreset =
    settings.page.width === 85 ? '85' : settings.page.width === 120 ? '120' : settings.page.width === 180 ? '180' : 'own'

  const sizeOptions = withCurrentOption(TEXT_SIZES, settings.page.size, (value) => `${value} pt`)

  const handlePresetChange = (value: WidthPreset) => {
    if (value === 'own') return
    setSizeError('')
    change({ page: { width: Number(value), height: PRESET_HEIGHT[value] } })
  }

  const chooseColors = async (colors: 'safe' | 'bw') => {
    const looks = await attempt(() => askEngine('color_curves', { graph: settings, colors }))
    if (looks) changeLooks(looks)
  }

  const noCurves = !drawing || drawing.curves.length === 0

  return (
    <>
      <Fold title="Size in the paper">
        <div className="rows">
          <label className="row">
            Width
            <Select value={preset} options={WIDTH_PRESETS} label="Page width preset" onChange={handlePresetChange} />
          </label>
          <div className="row">
            <span>Width, height</span>
            <span className="plot-pair">
              <NumberField
                value={settings.page.width}
                label="Width in millimetres"
                min={40}
                max={300}
                wrongText="Type a width between 40 and 300 mm."
                onChange={(width) => {
                  if (width !== null) change({ page: { width: round2(width) } })
                }}
                onError={setSizeError}
              />
              <NumberField
                value={settings.page.height}
                label="Height in millimetres"
                min={30}
                max={250}
                wrongText="Type a height between 30 and 250 mm."
                onChange={(height) => {
                  if (height !== null) change({ page: { height: round2(height) } })
                }}
                onError={setSizeError}
              />
            </span>
          </div>
        </div>
        {sizeError && (
          <p role="alert" className="warning">
            {sizeError}
          </p>
        )}
      </Fold>

      <Fold title="Text">
        <div className="rows">
          <label className="row">
            Font
            <Select value={settings.page.font} options={FONTS} label="Font" onChange={(font) => change({ page: { font } })} />
          </label>
          <label className="row">
            Size
            <Select
              value={String(settings.page.size)}
              options={sizeOptions}
              label="Text size"
              onChange={(value) => change({ page: { size: Number(value) } })}
            />
          </label>
        </div>
      </Fold>

      <Fold title="Colors">
        <div className="rows">
          <button type="button" className="box plot-full-btn" disabled={noCurves} onClick={() => void chooseColors('safe')}>
            Color, safe for color blindness
          </button>
          <button type="button" className="box plot-full-btn" disabled={noCurves} onClick={() => void chooseColors('bw')}>
            Black and white
          </button>
        </div>
      </Fold>
    </>
  )
}
