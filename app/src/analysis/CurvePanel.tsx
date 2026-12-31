import { useState } from 'react'
import { resultNumber } from '../shared/analysisText.ts'
import { Fold, Select, Switch, TextField } from '../shared/controls.tsx'
import { CURVE_CHOICES, curveWords } from '../shared/curveWords.ts'
import type { CurveDataset, CurveSettings, FittedParameter, ParameterSettings } from '../shared/engine.ts'
import { NumberField } from '../shared/graph/panel/NumberField.tsx'
import { Icon } from '../shared/Icon.tsx'
import { useReport } from './report.ts'

const ORDERS = [2, 3, 4, 5, 6].map((order) => [String(order), String(order)] as const)
const WEIGHTS = [['same', 'All the same'], ['counts', '1 / Y (counts)'], ['relative', '1 / Y² (relative)']] as const

/** The settings of a curve fit: its function, its parameters and its weights. */
export function CurvePanel() {
  const { settings: { curve }, result, place, change, hidden, flipHidden } = useReport()
  const more = result?.kind === 'curve' ? (result.datasets[place] as CurveDataset | undefined)?.more : null
  const parameters = more?.parameters.filter((one) => one.state !== 'calculated') ?? []
  const { equation } = curveWords(curve)
  const isOwn = curve.function === 'own'
  const send = (changes: Partial<CurveSettings>) => change({ curve: changes })
  return (
    <>
      <Fold title="Function">
        <div className="rows">
          <label className="row">Curve<Select value={curve.function} options={CURVE_CHOICES} label="Curve" onChange={(next) => send({ function: next, parameters: [] })} /></label>
          {curve.function === 'polynomial' && <label className="row">Order<Select value={String(curve.order)} options={ORDERS} label="Order" onChange={(order) => send({ order: Number(order), parameters: [] })} /></label>}
        </div>
        {isOwn ? (
          <>
            <label className="curve-own">y =<TextField value={curve.equation} label="Your equation" longest={1000} onDone={(text) => send({ equation: text })} /></label>
            {more?.equation_problem && <p role="alert" className="warning">{more.equation_problem}</p>}
            {parameters.length > 0 && <p className="hint">Parameters: {parameters.map((one) => one.name).join(', ')}. Give each one a starting value below.</p>}
            <p className="hint">Use x, numbers, + − * / ^ and brackets, and exp, ln, log, sqrt, abs, sin, cos, tan, pi. All other names are parameters.</p>
          </>
        ) : <p className="curve-equation">{equation}</p>}
      </Fold>
      {parameters.length > 0 && (
        <Fold title="Parameters">
          <div className="curve-limits curve-heads" aria-hidden><span>Start</span><span>At least</span><span>At most</span></div>
          {parameters.map((one) => <Parameter key={`${curve.function} ${one.name}`} parameter={one} text={curveWords(curve).parameters[one.name] ?? ''} />)}
          <p className="hint">Gray numbers are chosen by InkScope. Type your own to change them.</p>
          <div className="row analysis-switch curve-start">
            <span>Show the start curve</span>
            <Switch on={!hidden.has('start')} label="Show the start curve" onChange={() => flipHidden('start')} />
          </div>
        </Fold>
      )}
      <Fold title="Method">
        <div className="rows">
          <div className="row"><span>Rule</span><span className="value">Least squares</span></div>
          <label className="row">Weights<Select value={curve.weights} options={WEIGHTS} label="Weights" onChange={(weights) => send({ weights })} /></label>
        </div>
      </Fold>
    </>
  )
}

/** Where the search for one parameter begins, and what it may become */
function Parameter({ parameter: { name, value, automatic }, text }: { parameter: FittedParameter; text: string }) {
  const { settings: { curve }, change } = useReport()
  const [warning, setWarning] = useState('')
  const mine: ParameterSettings = curve.parameters.find((one) => one.name === name) ?? { name, start: null, low: null, high: null, fixed: false }
  const send = (changes: Partial<ParameterSettings>) => change({ curve: { parameters: [...curve.parameters.filter((one) => one.name !== name), { ...mine, ...changes }] } })
  const isGood = (low: number | null, high: number | null) => (low !== null && high !== null && low >= high ? '“At least” must be smaller than “At most”.' : '')
  const flip = () => {
    // The found value is what the user sees now, so nothing moves when it becomes fixed.
    const found = value === null ? automatic : Number(value.toPrecision(6))
    send(mine.fixed ? { fixed: false } : { fixed: true, start: mine.start ?? found })
  }
  return (
    <div role="group" aria-label={`Parameter ${name}`} className="curve-parameter">
      <div>
        <strong>{name}</strong>
        <span className="cut" title={text}>{text}</span>
        <button className="tick" role="checkbox" aria-checked={mine.fixed} aria-label={`Keep ${name} fixed`} onClick={flip}><Icon name="tick" size={13} /></button>
        <span>Fixed</span>
      </div>
      <div className="curve-limits">
        <NumberField label={`Start of ${name}`} value={mine.start} placeholder={resultNumber(automatic)} allowEmpty={!mine.fixed} onError={setWarning} onChange={(start) => send({ start })} />
        <NumberField label={`Smallest value of ${name}`} value={mine.low} placeholder="–" allowEmpty onError={setWarning} check={(low) => isGood(low, mine.high)} onChange={(low) => send({ low })} />
        <NumberField label={`Largest value of ${name}`} value={mine.high} placeholder="–" allowEmpty onError={setWarning} check={(high) => isGood(mine.low, high)} onChange={(high) => send({ high })} />
      </div>
      {warning && <p role="alert" className="warning">{warning}</p>}
    </div>
  )
}
