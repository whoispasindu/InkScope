import { useApp } from '../../shared/app.ts'
import { Fold, Select } from '../../shared/controls.tsx'
import type { ErrorKind } from '../../shared/engine.ts'
import { useGraph } from '../editor.ts'
import { caption } from './caption.ts'
import { withCurrentOption } from './units.ts'
import { isXY } from '../curves.ts'

const ERROR_OPTIONS: readonly (readonly [ErrorKind, string])[] = [
  ['none', 'None'],
  ['sd', 'Standard deviation'],
  ['se', 'Standard error'],
  ['ci95', '95% confidence'],
]

const DRAWN_AS_OPTIONS: readonly (readonly ['bars' | 'band', string])[] = [
  ['bars', 'Bars'],
  ['band', 'Shaded band'],
]

const CAP_OPTIONS: readonly (readonly [string, string])[] = [
  ['0', 'No cap'],
  ['1', '1 mm'],
  ['1.5', '1.5 mm'],
  ['2', '2 mm'],
  ['3', '3 mm'],
]

const LINE_WIDTH_OPTIONS: readonly (readonly [string, string])[] = [
  ['0.5', '0.5 pt'],
  ['0.75', '0.75 pt'],
  ['1', '1.0 pt'],
  ['1.5', '1.5 pt'],
]

/** Errors tab of Plot Details: error bar type, style and a ready-to-copy caption sentence. */
export function ErrorPane() {
  const { say } = useApp()
  const { settings, drawing, change } = useGraph()

  if (!drawing) return null

  if (drawing.errors_from === 'nothing' || settings.kind === 'histogram' || settings.kind === 'stacked') {
    return (
      <p className="plot-empty">
        Error bars need repeated rows, or a column with the errors. Choose “Draw their mean” on the Data tab, or set “Plot as” of the error column
        to “Y error” in the worksheet.
      </p>
    )
  }

  const fromColumns = drawing.errors_from === 'columns'
  const xy = isXY(settings.kind)
  const errOn = settings.errors.show !== 'none'
  const errBars = errOn && !(xy && settings.errors.band)
  const capOptions = withCurrentOption(CAP_OPTIONS, settings.errors.cap, (value) => `${value} mm`)
  const widthOptions = withCurrentOption(LINE_WIDTH_OPTIONS, settings.errors.width, (value) => `${value} pt`)
  const captionText = caption(settings, drawing)

  const copyCaption = () => {
    if (!navigator.clipboard) {
      say('Copying is blocked here. Select the text instead.')
      return
    }
    void navigator.clipboard.writeText(captionText).then(
      () => say('Copied.'),
      () => say('Copying is blocked here. Select the text instead.'),
    )
  }

  return (
    <>
      <Fold title="Error bars">
        <div className="rows">
          <label className="row">
            {fromColumns ? 'They are' : 'They show'}
            <Select
              value={settings.errors.show}
              options={ERROR_OPTIONS}
              label={fromColumns ? 'They are' : 'They show'}
              onChange={(show) => change({ errors: { show } })}
            />
          </label>
          {errOn && xy && (
            <label className="row">
              Drawn as
              <Select
                value={settings.errors.band ? 'band' : 'bars'}
                options={DRAWN_AS_OPTIONS}
                label="Drawn as"
                onChange={(value) => change({ errors: { band: value === 'band' } })}
              />
            </label>
          )}
          {errBars && (
            <>
              <label className="row">
                Cap width
                <Select
                  value={String(settings.errors.cap)}
                  options={capOptions}
                  label="Cap width"
                  onChange={(value) => change({ errors: { cap: Number(value) } })}
                />
              </label>
              <label className="row">
                Line width
                <Select
                  value={String(settings.errors.width)}
                  options={widthOptions}
                  label="Line width"
                  onChange={(value) => change({ errors: { width: Number(value) } })}
                />
              </label>
            </>
          )}
        </div>
        {fromColumns && (
          <p className="hint">InkScope draws the numbers of the error columns as they are. Say here what they show, so your caption is right.</p>
        )}
      </Fold>

      <Fold title="For your caption">
        <p className="plot-caption">{captionText}</p>
        <button type="button" className="box" onClick={copyCaption}>
          Copy
        </button>
      </Fold>
    </>
  )
}
