import { useApp } from '../../app.ts'
import { MARK_WORDS, pText } from '../../compareWords.ts'
import { Fold, Select } from '../../controls.tsx'
import type { DrawnMarks, GraphSettings } from '../../engine.ts'
import { Icon } from '../../Icon.tsx'
import { many } from '../../text.ts'
import { useStartAnalysis } from '../../useStartAnalysis.ts'
import { useGraph } from '../editor.ts'
import { linkMarks } from '../linkMarks.ts'
import { markTest } from './groupCaption.ts'

const TEXT_OPTIONS = [['stars', 'Stars'], ['p', 'p values']] as const
const SHOW_OPTIONS: readonly (readonly [GraphSettings['marks']['show'], string])[] = [['auto', 'Automatic'], ['all', 'All pairs'], ['clear', 'Only p < 0.05'], ['chosen', 'Chosen pairs']]

/** The marks of a test above the groups: from which report, for which pairs, and how they are written */
export function MarksFolds() {
  const { project, showAnalysis } = useApp()
  const startAnalysis = useStartAnalysis()
  const { table, settings, drawing, change, onPage } = useGraph()
  const marks = drawing?.marks ?? null
  const reports = project?.analyses.filter((item) => item.kind === 'compare' && item.table === settings.table) ?? []
  const linked = reports.find((item) => settings.fits.includes(item.id))
  // The engine says why if the linked report does not fit. Others that cannot fit are not in the list.
  const fitting = reports.filter((item) => item === linked || (item.compare.question !== 'one' && item.group === settings.group && item.ys.every((y) => settings.ys.includes(y))))
  const count = marks?.pairs.filter((pair) => pair.level !== null).length ?? 0

  return (
    <>
      <Fold title="Marks of a test">
        {onPage === null && fitting.length > 0 && (
          <div className="rows">
            <Select
              value={linked?.id ?? ''}
              options={[['', 'No marks'], ...fitting.map(({ id, name }) => [id, name] as const)]}
              label="Report"
              onChange={(id) => change(linkMarks(settings.fits, project!.analyses, id))}
            />
          </div>
        )}
        {marks && !marks.problem && (
          <div className="rows plot-mark-rows">
            <label className="row">
              Write
              <Select value={settings.marks.text} options={TEXT_OPTIONS} label="Write" onChange={(text) => change({ marks: { text } })} />
            </label>
            <label className="row">
              Show
              <Select value={settings.marks.show} options={SHOW_OPTIONS} label="Show marks" onChange={(show) => change({ marks: show === 'chosen' ? { show, chosen: shownPairs(marks) } : { show } })} />
            </label>
            <div className="row plot-stat-row"><span>Drawn</span><span className="value">{count ? many(count, 'mark') : 'None'}</span></div>
          </div>
        )}
        {marks?.problem && <p role="alert" className="warning">{marks.problem}</p>}
        {marks && !marks.problem && <p className="hint">{markTest(marks)}. If the data or the test changes, the marks change too.</p>}
        {!marks && <p className="hint">Marks always come from a report with the same values. You cannot draw stars by hand, so a figure never shows a result that no test gave.</p>}
        {linked && <button type="button" className="box plot-mark-report" onClick={() => showAnalysis(linked.id)}>Open the report</button>}
        {!linked && onPage === null && <button type="button" className="box plot-mark-report" onClick={() => void startAnalysis('compare', table, settings.ys, settings.group, settings.second)}>Compare these groups</button>}
      </Fold>
      {marks && marks.pairs.length > 0 && <PairsFold marks={marks} />}
    </>
  )
}

const shownPairs = (marks: DrawnMarks) => marks.pairs.filter((pair) => pair.level !== null).map(({ first, second }): [string, string] => [first, second])

function PairsFold({ marks }: { marks: DrawnMarks }) {
  const { settings, change } = useGraph()
  const flip = (place: number) => {
    const { first, second } = marks.pairs[place]
    const now = shownPairs(marks)
    const isOn = marks.pairs[place].level !== null
    change({ marks: { show: 'chosen', chosen: isOn ? now.filter(([a, b]) => a !== first || b !== second) : [...now, [first, second]] } })
  }
  return (
    <Fold title="Pairs">
      <div className="plot-checks">
        {marks.pairs.map(({ name, p, mark, from, to, level }, place) => {
          const hidden = from === null || to === null
          return (
            <div className="plot-check-item plot-mark-pair" key={name}>
              <button type="button" className="tick" role="checkbox" aria-checked={level !== null} aria-label={`Show ${name}`} disabled={hidden} title={hidden ? 'One of these groups is hidden.' : undefined} onClick={() => flip(place)}>
                <Icon name="tick" size={13} />
              </button>
              <span className="plot-check-text" onClick={() => hidden || flip(place)}>{name}</span>
              <span className="value" title={MARK_WORDS[mark]}>{pText(p)}</span>
            </div>
          )
        })}
      </div>
      {settings.marks.show === 'auto' && marks.pairs.some((pair) => pair.level === null && pair.from !== null && pair.to !== null) && <p className="hint">With many pairs, only the clear differences have a mark.</p>}
    </Fold>
  )
}
