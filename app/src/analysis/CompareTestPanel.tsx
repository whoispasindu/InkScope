import { cellPairs, CORRECTIONS, SQUARES, TESTS, testsFor } from '../shared/compareWords.ts'
import { Fold, Select } from '../shared/controls.tsx'
import type { CompareResult, CompareSettings, GroupTest } from '../shared/engine.ts'
import { many } from '../shared/text.ts'
import { hasPairs } from './compareSections.ts'
import { factorNames } from './compareSentences.ts'
import { useReport } from './report.ts'
import { useChooseTest } from './useChooseTest.ts'

/** The test that the user chose, and which pairs of groups it compares. */
export function CompareTestPanel() {
  const { settings: { compare }, result, change, goTo } = useReport()
  const chooseTest = useChooseTest()
  const { question, test, side } = compare
  const names = (result as CompareResult | null)?.datasets.map((dataset) => dataset.name) ?? []
  const send = (changes: Partial<CompareSettings>) => change({ compare: changes })
  const sides = question === 'one' ? [['two', 'Both'], ['greater', 'Only above'], ['less', 'Only below']] as const : [['two', 'Both'], ['greater', `Only ${names[1]} larger`], ['less', `Only ${names[1]} smaller`]] as const
  const tests = testsFor(question)
  return (
    <>
      <Fold title="Test">
        <div className="rows">
          <label className="row">Test<Select<GroupTest | ''> value={test} options={[...(test ? [] : [['', 'Choose…'] as const]), ...tests.map(([id, { name }]) => [id, name] as const)]} label="Test" onChange={(next) => next && chooseTest(next)} /></label>
          {test && !hasPairs(compare) && <label className="row">Sides<Select value={side} options={sides} label="Sides" onChange={(next) => send({ side: next })} /></label>}
          {question === 'factors' && <label className="row">Squares<Select value={String(compare.squares)} options={SQUARES.map(([id, name]) => [id, name] as const)} label="Squares" onChange={(squares) => send({ squares: Number(squares) })} /></label>}
        </div>
        <p className="hint">{test ? TESTS[question][test]!.use : 'Read the checks first. InkScope does not choose for you.'}</p>
        {question === 'factors' && <p className="hint">{SQUARES.find(([id]) => Number(id) === compare.squares)![2]}</p>}
        {test && tests.length > 1 && <button className="box compare-tests" onClick={() => goTo('other')}>Compare the tests</button>}
      </Fold>
      {test && hasPairs(compare) && result && <Pairs result={result as CompareResult} send={send} />}
    </>
  )
}

function Pairs({ result: { compare: report, datasets }, send }: { result: CompareResult; send: (changes: Partial<CompareSettings>) => void }) {
  const { settings, table } = useReport()
  const { compare } = settings
  const count = report.pairs.length
  const against = compare.pairs === 'control' ? (datasets.some((dataset) => dataset.key === compare.control) ? compare.control : datasets[0].key) : compare.pairs
  return (
    <Fold title="Which groups differ">
      <div className="rows">
        {compare.question === 'factors' ? (
          <Select value={compare.cells} options={cellPairs(...factorNames(settings, table))} label="Pairs" onChange={(cells) => send({ cells })} />
        ) : (
          <Select
            value={against} options={[['all', 'All pairs'], ...datasets.map((dataset) => [dataset.key, `Each against ${dataset.name}`] as const), ['none', 'None']]} label="Pairs"
            onChange={(next) => send(next === 'all' || next === 'none' ? { pairs: next } : { pairs: 'control', control: next })}
          />
        )}
        {count > 1 && <label className="row">Correction<Select value={report.correction} options={report.corrections.map((id) => [id, CORRECTIONS[id].name] as const)} label="Correction" onChange={(correction) => send({ correction })} /></label>}
        <div className="row"><span>In this report</span><span className="value">{count ? many(count, 'pair') : 'None'}</span></div>
      </div>
      {count > 1 && <p className="hint">{CORRECTIONS[report.correction].use}</p>}
    </Fold>
  )
}
