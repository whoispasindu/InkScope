import { resultNumber } from '../shared/analysisText.ts'
import type { FoundPeak } from '../shared/engine.ts'
import { whole } from '../shared/text.ts'
import { ChartWindow } from './ChartWindow.tsx'
import { useReport } from './report.ts'

/** A clicked peak: where it is, who found it, and how to remove it. */
export function PeakWindow({ peak, number, left, top }: { peak: FoundPeak; number: number; left: number; top: number }) {
  const { removePeak, showRow, settings, result, place } = useReport()
  const { units, y } = result!.datasets[place]
  const show = (value: number, unit: string) => `${resultNumber(value, settings.decimals)}${unit && ` ${unit}`}`
  return (
    <ChartWindow name="This peak" title={`Peak ${number}`} left={left} top={top}>
      <p>
        At {show(peak.x, units.x)}, row {whole(peak.row)}
        <br />
        Height {show(peak.height, units.y)}
        <br />
        {peak.added === null ? 'Found by InkScope' : 'Added by you'}
      </p>
      <footer>
        <button className="box" onClick={() => removePeak(peak)}>Remove</button>
        <button className="box" title="Show this row in the data" onClick={() => showRow(y, peak.row)}>Data</button>
      </footer>
    </ChartWindow>
  )
}
