import { useState } from 'react'
import { Fold, Select } from '../../shared/controls.tsx'
import type { CurveStyle, GraphSettings } from '../../shared/engine.ts'
import { useGraph } from '../editor.ts'
import { INK, round2 } from '../figure/units.ts'
import { NumberField } from './NumberField.tsx'
import { SAFE_COLORS, withCurrentOption } from './units.ts'
import { curveStyle, isXY } from '../curves.ts'

type WidthPreset = '85' | '120' | '180' | 'own'

const WIDTH_PRESETS: readonly (readonly [WidthPreset, string])[] = [
  ['85', 'One column, 85 mm'],
  ['120', 'Middle, 120 mm'],
  ['180', 'Two columns, 180 mm'],
  ['own', 'Other'],
]

const PRESET_HEIGHT: Record<Exclude<WidthPreset, 'own'>, number> = { '85': 65, '120': 84, '180': 110 }

const FONT_OPTIONS: readonly (readonly [GraphSettings['page']['font'], string])[] = [
  ['Arial', 'Arial'],
  ['Times New Roman', 'Times New Roman'],
]

const TEXT_SIZES: readonly (readonly [string, string])[] = [
  ['5', '5 pt'],
  ['6', '6 pt'],
  ['7', '7 pt'],
  ['8', '8 pt'],
  ['9', '9 pt'],
  ['10', '10 pt'],
  ['12', '12 pt'],
  ['14', '14 pt'],
  ['18', '18 pt'],
]

const BW_GRAYS: readonly string[] = ['#111111', '#4b4b4b', '#7a7a7a', '#a3a3a3', '#c8c8c8']
const BW_DASHES: readonly CurveStyle['dash'][] = ['solid', 'dashed', 'dotted', 'solid', 'dashed']
const BW_SHAPES: readonly CurveStyle['shape'][] = ['circle', 'square', 'triangle', 'diamond', 'down']

/** Page tab of Plot Details: size on paper, font and text size, and color/B&W presets. */
export function PagePane() {
  const { settings, drawing, change } = useGraph()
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

  const useColor = () => {
    if (!drawing || drawing.curves.length === 0) return
    const styles: Record<string, CurveStyle> = {}
    for (let index = 0; index < drawing.curves.length; index++) {
      const curve = drawing.curves[index]
      styles[curve.key] = {
        ...curveStyle(settings, curve),
        color: SAFE_COLORS[index % SAFE_COLORS.length],
        dash: 'solid',
        hollow: false,
      }
    }
    change({ styles })
  }

  const useBW = () => {
    if (!drawing || drawing.curves.length === 0) return
    const xy = isXY(settings.kind)
    const styles: Record<string, CurveStyle> = {}
    for (let index = 0; index < drawing.curves.length; index++) {
      const curve = drawing.curves[index]
      styles[curve.key] = {
        ...curveStyle(settings, curve),
        color: xy ? INK : BW_GRAYS[index % BW_GRAYS.length],
        dash: BW_DASHES[index % BW_DASHES.length],
        hollow: index % 2 === 1,
        shape: BW_SHAPES[index % BW_SHAPES.length],
      }
    }
    change({ styles })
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
            <Select value={settings.page.font} options={FONT_OPTIONS} label="Font" onChange={(font) => change({ page: { font } })} />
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
          <button type="button" className="box plot-full-btn" disabled={noCurves} onClick={useColor}>
            Color, safe for color blindness
          </button>
          <button type="button" className="box plot-full-btn" disabled={noCurves} onClick={useBW}>
            Black and white
          </button>
        </div>
      </Fold>
    </>
  )
}
