import { resultNumber } from '../shared/analysisText.ts'
import { Fold, Select } from '../shared/controls.tsx'
import type { PeaksDataset, SignalSettings, SmoothDataset } from '../shared/engine.ts'
import { NumberField } from '../shared/graph/panel/NumberField.tsx'
import { many } from '../shared/text.ts'
import { useReport } from './report.ts'

const SMOOTHINGS = [['none', 'None'], ['polynomial', 'Savitzky–Golay'], ['mean', 'Moving average']] as const
const ORDERS = [['2', '2'], ['3', '3'], ['4', '4']] as const
const BASELINES = [['none', 'None'], ['auto', 'Automatic'], ['ends', 'Line between the ends'], ['points', 'Chosen points']] as const
const STIFFNESSES = [['3', '3, follows the curve'], ['4', '4'], ['5', '5'], ['6', '6, normal'], ['7', '7'], ['8', '8'], ['9', '9, almost straight']] as const
const DIRECTIONS = [['up', 'Up'], ['down', 'Down']] as const
const SHAPES = [['none', 'Do not fit'], ['gaussian', 'Gaussian'], ['lorentzian', 'Lorentzian']] as const

/** The fewest points for this order. The number of points is always odd. */
const fewestPoints = ({ smoothing, order }: Pick<SignalSettings, 'smoothing' | 'order'>) => (smoothing === 'polynomial' ? (order + 2) | 1 : 3)

/** The settings of peaks and of a new curve: smoothing, baseline, and how to find and fit the peaks. */
export function SignalPanel() {
  const { settings: { kind, signal }, result, place, change, setMode } = useReport()
  const dataset = result?.datasets[place] as PeaksDataset | SmoothDataset | undefined
  const send = (changes: Partial<SignalSettings>) => change({ signal: changes })
  /** A change that needs more points also makes the number larger. */
  const smoothWith = (changes: Partial<SignalSettings>) => send({ ...changes, width: Math.max(signal.width, fewestPoints({ ...signal, ...changes })) })
  const knots = signal.knots.filter((knot) => knot.curve === dataset?.key)
  const chooseBaseline = (baseline: SignalSettings['baseline']) => {
    setMode(baseline === 'points' ? 'baseline' : 'look')
    const first = baseline === 'points' && !knots.length && dataset?.more ? { knots: [...signal.knots, ...dataset.more.knots.map((knot) => ({ curve: dataset.key, ...knot }))] } : {}
    send({ baseline, ...first })
  }
  return (
    <>
      <Fold title="Smoothing">
        <div className="rows">
          <label className="row">Method<Select value={signal.smoothing} options={SMOOTHINGS} label="Smoothing" onChange={(smoothing) => smoothWith({ smoothing })} /></label>
          {signal.smoothing !== 'none' && (
            <label className="row">
              Points
              <NumberField
                label="Points" value={signal.width} whole min={3} max={201} wrongText="Type a whole number from 3 to 201."
                check={(width) => (width! < fewestPoints(signal) - 1 ? `Order ${signal.order} needs at least ${fewestPoints(signal)} points.` : '')}
                onChange={(width) => send({ width: width! | 1 })} // Odd, so each point has as many neighbors on both sides
              />
            </label>
          )}
          {signal.smoothing === 'polynomial' && <label className="row">Order<Select value={String(signal.order)} options={ORDERS} label="Order" onChange={(order) => smoothWith({ order: Number(order) })} /></label>}
        </div>
        {signal.smoothing === 'polynomial' && <p className="hint">A small curve through the neighbors of each point. It keeps peaks better than an average.</p>}
      </Fold>
      <Fold title="Baseline">
        <div className="rows">
          <label className="row">Method<Select value={signal.baseline} options={BASELINES} label="Baseline" onChange={chooseBaseline} /></label>
          {signal.baseline === 'auto' && <label className="row">Stiffness<Select value={String(signal.stiffness)} options={STIFFNESSES} label="Stiffness" onChange={(stiffness) => send({ stiffness: Number(stiffness) })} /></label>}
          {signal.baseline === 'points' && (
            <>
              <div className="row"><span>Baseline</span><span className="value">{many(knots.length, 'point')}</span></div>
              {knots.length > 0 && <button className="box signal-all" onClick={() => send({ knots: signal.knots.filter((knot) => knot.curve !== dataset?.key) })}>Remove all points</button>}
            </>
          )}
        </div>
        {signal.baseline === 'auto' && <p className="hint">If the baseline climbs into a peak, make it stiffer.</p>}
        {signal.baseline === 'points' && <p className="hint">Choose “Baseline points” above the graph, then click.</p>}
      </Fold>
      {kind === 'peaks' && <PeakSettings dataset={dataset as PeaksDataset | undefined} />}
    </>
  )
}

function PeakSettings({ dataset }: { dataset: PeaksDataset | undefined }) {
  const { settings: { signal }, change } = useReport()
  const send = (changes: Partial<SignalSettings>) => change({ signal: changes })
  const removed = signal.removed.filter((place) => place.curve === dataset?.key)
  const unit = dataset?.units.x ? ` (${dataset.units.x})` : ''
  return (
    <>
      <Fold title="Find peaks">
        <div className="rows">
          {/* A peak that points down has no height without a baseline. */}
          <label className="row">Peaks point<Select value={signal.direction} options={DIRECTIONS} label="Peaks point" onChange={(direction) => send({ direction, ...(direction === 'down' && signal.baseline === 'none' ? { baseline: 'auto' } : {}) })} /></label>
          <label className="row">Smallest height (%)<NumberField label="Smallest height (%)" value={signal.least} max={100} wrongText="Type a number above 0 and up to 100." check={(least) => (least! > 0 ? '' : 'Type a number above 0 and up to 100.')} onChange={(least) => send({ least: least! })} /></label>
          <label className="row"><span>Distance{unit}</span><NumberField label={`Distance${unit}`} value={signal.apart} placeholder={dataset?.more ? resultNumber(dataset.more.apart) : ''} allowEmpty min={0} wrongText="Type zero or a larger number." onChange={(apart) => send({ apart })} /></label>
          <div className="row"><span>In this report</span><span className="value">{dataset?.more ? many(dataset.more.peaks.length, 'peak') : '–'}</span></div>
          {removed.length > 0 && <button className="box signal-all" onClick={() => send({ removed: signal.removed.filter((place) => place.curve !== dataset?.key) })}>Bring back {many(removed.length, 'removed peak')}</button>}
        </div>
        <p className="hint">A peak must stand out by this part of the highest one.</p>
      </Fold>
      <Fold title="Fit the peaks">
        <div className="rows"><label className="row">Shape<Select value={signal.shape} options={SHAPES} label="Shape" onChange={(shape) => send({ shape })} /></label></div>
        <p className="hint">Fitting separates peaks that overlap, and gives an error for every number.</p>
      </Fold>
    </>
  )
}
