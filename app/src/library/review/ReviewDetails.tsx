import { useRef, type KeyboardEvent } from 'react'
import { Icon } from '../../shared/Icon.tsx'
import type { ImportRow, ImportWay } from '../../shared/library/libraryEngine.ts'
import '../../shared/library/reference.css'
import { chosenWay } from './reviewChoices.ts'

interface ReviewDetailsProps {
  row: ImportRow | null
  ways: Readonly<Record<string, ImportWay>>
  emptyText: string
  onChooseWay: (row: ImportRow, way: ImportWay) => void
}

/** Details of the selected entry in the import review: facts table, raw lines, choices and lock note. */
export function ReviewDetails({ row, ways, emptyText, onChooseWay }: ReviewDetailsProps) {
  const radioRefs = useRef<(HTMLButtonElement | null)[]>([])

  if (!row) {
    return (
      <div className="review-details" tabIndex={0} role="region" aria-label="The selected entry">
        {emptyText && <p className="review-explain">{emptyText}</p>}
      </div>
    )
  }

  const active = chosenWay(row, ways)

  const onRadioKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
    if (!step || row.ways.length < 2) return
    event.preventDefault()
    const current = row.ways.findIndex((item) => item.id === active?.id)
    const next = (current + step + row.ways.length) % row.ways.length
    onChooseWay(row, row.ways[next].id)
    radioRefs.current[next]?.focus()
  }

  return (
    <div className="review-details" tabIndex={0} role="region" aria-label="The selected entry">
      <h3 className="review-detail-head">{row.head}</h3>
      <p className="review-explain">{row.text}</p>

      {row.facts.length > 0 && (
        <div className="review-facts">
          <div className="review-fact-head">
            <span />
            <span>In your library</span>
            <span>In the file</span>
          </div>
          {row.facts.map((fact, index) => (
            <div key={`${fact.name}-${index}`} className={fact.differs ? 'review-fact differs' : 'review-fact'}>
              <span className="review-fact-name">{fact.name}</span>
              <span className="review-fact-val">{fact.mine || '–'}</span>
              <span className="review-fact-val review-fact-file">{fact.file || '–'}</span>
            </div>
          ))}
        </div>
      )}

      {row.lines.length > 0 && (
        <pre className="cite-entry review-raw">
          {row.lines.map((line) => (
            <span key={line.number} className={line.wrong ? 'review-raw-line wrong' : 'review-raw-line'}>
              <span className="review-raw-num">{line.number}</span>
              <span>{line.text || ' '}</span>
            </span>
          ))}
        </pre>
      )}

      {row.ways.length > 1 && (
        <div className="review-ways" role="radiogroup" aria-label="What to do" onKeyDown={onRadioKeyDown}>
          {row.ways.map((item, index) => (
            <button
              key={item.id}
              ref={(node) => {
                radioRefs.current[index] = node
              }}
              type="button"
              role="radio"
              aria-checked={active?.id === item.id}
              onClick={() => onChooseWay(row, item.id)}
            >
              <span className="choice-dot" />
              <span className="review-way-text">
                <strong>{item.title}</strong>
                {item.text && <small>{item.text}</small>}
              </span>
            </button>
          ))}
        </div>
      )}

      {row.note && (
        <p className="review-note">
          <span className="review-lock">
            <Icon name="lock" size={16} />
          </span>
          <span>{row.note}</span>
        </p>
      )}
    </div>
  )
}
