import { resultNumber } from '../shared/analysisText.ts'
import { pairsName, pText, testName } from '../shared/compareWords.ts'
import type { CompareResult } from '../shared/engine.ts'
import { ChartWindow } from './ChartWindow.tsx'
import { hasPairs } from './compareSections.ts'
import { useReport } from './report.ts'

/** A clicked mark: which groups it compares, and where its number comes from. */
export function PairWindow({ pair: place, left, top }: { pair: number; left: number; top: number }) {
  const { result, settings, goTo } = useReport()
  const { compare, datasets } = result as CompareResult
  const { name, difference, p, mark } = compare.pairs[place]
  const unit = datasets[0].units.y
  const several = hasPairs(settings.compare)
  return (
    <ChartWindow name="This pair" title={name} left={left} top={top}>
      <p>
        Difference {resultNumber(difference, settings.decimals)}{unit && ` ${unit}`}
        <br />
        {pText(p)} ({mark})
        <br />
        {testName(settings.compare)}{several && `, ${pairsName(settings.compare, compare.correction)}`}
      </p>
      <footer><button className="box" onClick={() => goTo(several ? 'pairs' : 'result')}>Show the numbers</button></footer>
    </ChartWindow>
  )
}
