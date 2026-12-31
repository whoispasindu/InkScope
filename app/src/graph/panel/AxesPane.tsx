import { useState } from 'react'
import { formatNumber } from '../../shared/cells.ts'
import { Fold, Select, Switch, TextField } from '../../shared/controls.tsx'
import type { AxisSettings, DrawnAxis, GraphKind, GraphSettings } from '../../shared/engine.ts'
import { whole } from '../../shared/text.ts'
import { NO_RANGE, useGraph } from '../editor.ts'
import { NumberField } from './NumberField.tsx'
import { dateText, readDate } from './units.ts'

const SCALE_OPTIONS: readonly (readonly ['linear' | 'log', string])[] = [
  ['linear', 'Linear'],
  ['log', 'Logarithmic'],
]

const TICK_OPTIONS: readonly (readonly [GraphSettings['ticks'], string])[] = [
  ['inside', 'Inside'],
  ['outside', 'Outside'],
]

interface AxisGroupProps {
  head: string
  axis: AxisSettings
  drawn: DrawnAxis
  kind: GraphKind
  isLeftY: boolean
  onChange: (patch: Partial<AxisSettings>) => void
}

function AxisGroup({ head, axis, drawn, kind, isLeftY, onChange }: AxisGroupProps) {
  const [error, setError] = useState('')
  const stateKey = `${axis.low}\0${axis.high}\0${axis.step}\0${axis.log}\0${drawn.kind}\0${kind}`
  const [prevKey, setPrevKey] = useState(stateKey)
  if (prevKey !== stateKey) {
    setPrevKey(stateKey)
    setError('')
  }

  const mustStartZero = isLeftY && (kind === 'column' || kind === 'histogram')
  const canLog = drawn.kind === 'number' && kind !== 'histogram' && !((kind === 'column' || kind === 'stacked') && isLeftY)

  const handleTitleDone = (next: string) => {
    onChange({ title: next === drawn.auto_title ? null : next })
  }

  const checkBound = (side: 'low' | 'high') => (value: number | null) => {
    if (axis.log && value !== null && value <= 0) return 'A logarithmic axis needs numbers above zero.'
    if (mustStartZero && side === 'low' && value !== null && value !== 0) {
      return 'Columns must start at zero. Otherwise their heights would mislead the reader.'
    }
    const low = side === 'low' ? (value ?? drawn.auto.low) : (axis.low ?? drawn.auto.low)
    const high = side === 'high' ? (value ?? drawn.auto.high) : (axis.high ?? drawn.auto.high)
    if (!(low < high)) return '“From” must be smaller than “to”.'
    return ''
  }

  const checkStep = (value: number | null) => {
    if (value !== null && value <= 0) return 'The step must be above zero.'
    return ''
  }

  const handleDateDone = (side: 'low' | 'high') => (raw: string) => {
    const parsed = readDate(raw)
    if (parsed === 'wrong') {
      setError('Type a date, for example 2026-01-31.')
      return
    }
    const low = side === 'low' ? (parsed ?? drawn.auto.low) : (axis.low ?? drawn.auto.low)
    const high = side === 'high' ? (parsed ?? drawn.auto.high) : (axis.high ?? drawn.auto.high)
    if (!(low < high)) {
      setError('“From” must be smaller than “to”.')
      return
    }
    setError('')
    if (parsed !== axis[side]) onChange(side === 'low' ? { low: parsed } : { high: parsed })
  }

  const handleScaleChange = (value: 'linear' | 'log') => {
    setError('')
    onChange({ ...NO_RANGE, log: value === 'log' })
  }

  const notShownText =
    drawn.not_shown > 0
      ? drawn.not_shown === 1
        ? '1 point is zero or below, so a logarithmic axis cannot show it.'
        : `${whole(drawn.not_shown)} points are zero or below, so a logarithmic axis cannot show them.`
      : ''
  const note = error || notShownText

  return (
    <Fold title={head}>
      <div className="rows">
        <label className="row">
          Title
          <TextField value={axis.title ?? drawn.auto_title} label={`${head} title`} onDone={handleTitleDone} />
        </label>

        {drawn.kind === 'number' && (
          <>
            <div className="row">
              <span>From, to</span>
              <span className="plot-pair">
                <NumberField
                  value={axis.low}
                  placeholder={formatNumber(drawn.auto.low)}
                  label={`${head} from`}
                  allowEmpty
                  check={checkBound('low')}
                  onChange={(low) => onChange({ low })}
                  onError={setError}
                />
                <NumberField
                  value={axis.high}
                  placeholder={formatNumber(drawn.auto.high)}
                  label={`${head} to`}
                  allowEmpty
                  check={checkBound('high')}
                  onChange={(high) => onChange({ high })}
                  onError={setError}
                />
              </span>
            </div>
            <label className="row">
              Step
              {axis.log ? (
                <input disabled value="" placeholder="Set by the scale" aria-label={`${head} step`} />
              ) : (
                <NumberField
                  value={axis.step}
                  placeholder={drawn.auto.step !== null ? formatNumber(drawn.auto.step) : ''}
                  label={`${head} step`}
                  allowEmpty
                  check={checkStep}
                  onChange={(step) => onChange({ step })}
                  onError={setError}
                />
              )}
            </label>
            {canLog && (
              <label className="row">
                Scale
                <Select value={axis.log ? 'log' : 'linear'} options={SCALE_OPTIONS} label={`${head} scale`} onChange={handleScaleChange} />
              </label>
            )}
          </>
        )}

        {drawn.kind === 'date' && (
          <div className="row">
            <span>From, to</span>
            <span className="plot-pair">
              <TextField
                value={axis.low === null ? '' : dateText(axis.low)}
                placeholder={dateText(drawn.auto.low)}
                label={`${head} from`}
                onDone={handleDateDone('low')}
              />
              <TextField
                value={axis.high === null ? '' : dateText(axis.high)}
                placeholder={dateText(drawn.auto.high)}
                label={`${head} to`}
                onDone={handleDateDone('high')}
              />
            </span>
          </div>
        )}
      </div>
      {note && (
        <p role="alert" className="warning">
          {note}
        </p>
      )}
    </Fold>
  )
}

/** Axes tab of Plot Details: X, Y and optional right Y axis, plus ticks and frame. */
export function AxesPane() {
  const { settings, drawing, change } = useGraph()

  if (!drawing) return null

  return (
    <>
      <AxisGroup head="X axis" axis={settings.x_axis} drawn={drawing.x_axis} kind={settings.kind} isLeftY={false} onChange={(patch) => change({ x_axis: patch })} />
      <AxisGroup head="Y axis" axis={settings.y_axis} drawn={drawing.y_axis} kind={settings.kind} isLeftY onChange={(patch) => change({ y_axis: patch })} />
      {drawing.right_axis && (
        <AxisGroup
          head="Right Y axis"
          axis={settings.right_axis}
          drawn={drawing.right_axis}
          kind={settings.kind}
          isLeftY={false}
          onChange={(patch) => change({ right_axis: patch })}
        />
      )}

      <Fold title="Ticks and frame">
        <div className="rows">
          <label className="row">
            Ticks
            <Select value={settings.ticks} options={TICK_OPTIONS} label="Ticks" onChange={(ticks) => change({ ticks })} />
          </label>
          <div className="row">
            <span>Small ticks</span>
            <Switch on={settings.small_ticks} label="Small ticks" onChange={(small_ticks) => change({ small_ticks })} />
          </div>
          <div className="row">
            <span>Full frame</span>
            <Switch on={settings.frame} label="Full frame" onChange={(frame) => change({ frame })} />
          </div>
        </div>
      </Fold>

      <p className="plot-axes-help">
        InkScope chose the gray numbers. Type your own to change one, or empty the box to go back. In titles, type <strong>^2</strong> for a
        superscript, <strong>_2</strong> for a subscript and <strong>\sigma</strong> for σ.
      </p>
    </>
  )
}
