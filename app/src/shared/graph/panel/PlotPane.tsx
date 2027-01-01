import { useApp } from '../../app.ts'
import { Fold, Select, Switch, TextField } from '../../controls.tsx'
import type { CurveStyle, GraphSettings } from '../../engine.ts'
import { useGraph } from '../editor.ts'
import { BoxFolds } from './BoxFolds.tsx'
import { LINE_WIDTHS, SWATCHES, withCurrentOption } from './units.ts'
import { canHaveLegend, curveName, curveStyle, hasLine, hasSymbol, isSpread, isXY } from '../../figure/curves.ts'

const CONNECT_OPTIONS: readonly (readonly [GraphSettings['connect'], string])[] = [
  ['straight', 'Straight'],
  ['smooth', 'Smooth'],
  ['step', 'Step'],
]

const DASH_OPTIONS: readonly (readonly [CurveStyle['dash'], string])[] = [
  ['solid', 'Solid'],
  ['dashed', 'Dashed'],
  ['dotted', 'Dotted'],
]

const SHAPE_OPTIONS: readonly (readonly [CurveStyle['shape'], string])[] = [
  ['circle', 'Circle'],
  ['square', 'Square'],
  ['triangle', 'Triangle'],
  ['diamond', 'Diamond'],
  ['down', 'Down triangle'],
]

const SIZE_OPTIONS: readonly (readonly [string, string])[] = [
  ['2', '2 pt'],
  ['3', '3 pt'],
  ['4', '4 pt'],
  ['5', '5 pt'],
  ['6', '6 pt'],
  ['8', '8 pt'],
]

/** Plot tab of Plot Details: line, color, symbol, name, right axis, shaded area and display. */
export function PlotPane() {
  const { say, project, showAnalysis } = useApp()
  const { settings, drawing, curve, change, changeCurves, onPage } = useGraph()

  if (!drawing || !curve) return null

  const style = curveStyle(settings, curve)
  const xy = isXY(settings.kind)
  const showLine = hasLine(settings.kind)
  const showSymbol = hasSymbol(settings.kind)

  const widthOptions = withCurrentOption(LINE_WIDTHS, style.width, (value) => `${value} pt`)
  const sizeOptions = withCurrentOption(SIZE_OPTIONS, style.size, (value) => `${value} pt`)

  const isOnRight = curve.column !== '' && settings.right.includes(curve.column)
  const leftCount = settings.ys.filter((id) => !settings.right.includes(id)).length
  const showRightAxis =
    onPage === null &&
    (settings.kind === 'line' || settings.kind === 'scatter' || settings.kind === 'both') &&
    !settings.group &&
    settings.ys.length > 1 &&
    curve.column !== '' &&
    (isOnRight || leftCount > 1)

  const fits = xy && onPage === null ? (project?.analyses.filter((item) => item.kind !== 'compare' && settings.fits.includes(item.id)) ?? []) : []

  const otherCurves = drawing.curves.filter((item) => item.key !== curve.key)
  const showShadedArea = onPage === null && xy && drawing.curves.length >= 2
  const currentBand = settings.bands.find(([first]) => first === curve.key)
  const shadeTarget = currentBand && otherCurves.some((item) => item.key === currentBand[1]) ? currentBand[1] : ''
  const shadeOptions: (readonly [string, string])[] = [
    ['', 'Nothing'],
    ...otherCurves.map((item) => [item.key, curveName(settings, item)] as const),
  ]

  const handleHexDone = (raw: string) => {
    const normalized = raw.trim().replace(/^#?/, '#').toLowerCase()
    if (!/^#[0-9a-f]{6}$/.test(normalized)) {
      say('A color code has 6 letters or numbers, for example #0B957C.')
      return
    }
    if (normalized !== style.color.toLowerCase()) {
      changeCurves([curve.key], { color: normalized })
    }
  }

  const handleRightAxis = (on: boolean) => {
    const nextRight = on
      ? settings.right.includes(curve.column)
        ? settings.right
        : [...settings.right, curve.column]
      : settings.right.filter((id) => id !== curve.column)
    change({ right: nextRight })
  }

  const handleShadeChange = (target: string) => {
    const others = settings.bands.filter(([first]) => first !== curve.key)
    const bands: [string, string][] = target ? [...others, [curve.key, target]] : others
    change({ bands })
  }

  const applyAll = () => {
    changeCurves(
      drawing.curves.map((item) => item.key),
      { width: style.width, dash: style.dash, size: style.size, hollow: style.hollow },
    )
    say(`All curves now use the line and symbol size of ${curveName(settings, curve)}. Colors and shapes stay different.`)
  }

  return (
    <>
      {showLine && (
        <Fold title="Line">
          <div className="rows">
            <label className="row">
              Connect
              <Select value={settings.connect} options={CONNECT_OPTIONS} label="Connect" onChange={(connect) => change({ connect })} />
            </label>
            <label className="row">
              Style
              <Select value={style.dash} options={DASH_OPTIONS} label="Line style" onChange={(dash) => changeCurves([curve.key], { dash })} />
            </label>
            <label className="row">
              Width
              <Select
                value={String(style.width)}
                options={widthOptions}
                label="Line width"
                onChange={(value) => changeCurves([curve.key], { width: Number(value) })}
              />
            </label>
          </div>
        </Fold>
      )}

      <BoxFolds />

      {onPage === null || onPage === 'own' ? (
        <Fold title="Color">
          <div className="plot-swatches" role="group" aria-label="Color">
            {SWATCHES.map(([name, hex]) => (
              <button
                key={hex}
                type="button"
                className="plot-swatch"
                aria-pressed={style.color.toLowerCase() === hex}
                aria-label={name}
                title={name}
                style={{ background: hex }}
                onClick={() => changeCurves([curve.key], { color: hex })}
              />
            ))}
          </div>
          <label className="row">
            Color code
            <TextField key={curve.key} value={style.color.toUpperCase()} label="Color code" mono onDone={handleHexDone} />
          </label>
        </Fold>
      ) : (
        <p className="plot-empty">{onPage === 'bw' ? 'This page is black and white.' : 'This page uses the color-blind safe colors.'} Choose “Own colors” on the Page tab to change them here.</p>
      )}

      {showSymbol && (
        <Fold title="Symbol">
          <div className="rows">
            <label className="row">
              Shape
              <Select
                value={style.shape}
                options={SHAPE_OPTIONS}
                label="Symbol shape"
                onChange={(shape) => changeCurves([curve.key], { shape })}
              />
            </label>
            <label className="row">
              Size
              <Select
                value={String(style.size)}
                options={sizeOptions}
                label="Symbol size"
                onChange={(value) => changeCurves([curve.key], { size: Number(value) })}
              />
            </label>
            <div className="row">
              <span>Hollow symbol</span>
              <Switch on={style.hollow} label="Hollow symbol" onChange={(hollow) => changeCurves([curve.key], { hollow })} />
            </div>
          </div>
        </Fold>
      )}

      <Fold title="Name">
        <label className="row">
          Name
          <TextField
            key={curve.key}
            value={style.name}
            placeholder={curve.name}
            label="Curve name"
            onDone={(next) => changeCurves([curve.key], { name: next.trim() })}
          />
        </label>
      </Fold>

      {showRightAxis && (
        <Fold title="Axis on the right">
          <div className="row">
            <span>Right Y axis</span>
            <Switch on={isOnRight} label="Use right Y axis" onChange={handleRightAxis} />
          </div>
        </Fold>
      )}

      {showShadedArea && (
        <Fold title="Shaded area">
          <label className="row">
            Shade up to
            <Select value={shadeTarget} options={shadeOptions} label="Shade up to" onChange={handleShadeChange} />
          </label>
        </Fold>
      )}

      {fits.length > 0 && (
        <Fold title="From reports">
          <div className="rows">
            {fits.map((fit) => (
              <div className="row plot-fit" key={fit.id}>
                <span className="cut" title={fit.name}>{fit.name}</span>
                <button type="button" className="box" onClick={() => showAnalysis(fit.id)}>Report</button>
                <button type="button" className="box" onClick={() => change({ fits: settings.fits.filter((id) => id !== fit.id) })}>Remove</button>
              </div>
            ))}
          </div>
        </Fold>
      )}

      <Fold title="Display">
        <div className="rows">
          {(xy || isSpread(settings.kind)) && onPage === null && (
            <div className="row">
              <span>Excluded</span>
              <Switch on={settings.excluded} label="Show excluded points" onChange={(excluded) => change({ excluded })} />
            </div>
          )}
          {canHaveLegend(settings) && (
            <div className="row">
              <span>Show legend</span>
              <Switch on={settings.legend} label="Show legend" onChange={(legend) => change({ legend })} />
            </div>
          )}
          <div className="row">
            <span>Grid lines</span>
            <Switch on={settings.grid} label="Grid lines" onChange={(grid) => change({ grid })} />
          </div>
          {xy && drawing.curves.length > 1 && (
            <button type="button" className="box plot-full-btn" onClick={applyAll}>
              Use this line and size for all curves
            </button>
          )}
        </div>
      </Fold>
    </>
  )
}
