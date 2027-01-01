import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Icon } from '../../shared/Icon.tsx'
import type { ImportWay } from '../../shared/library/libraryEngine.ts'
import { chosenWay, groupHeading, HEAD_HEIGHT, isRowIncluded, ROW_HEIGHT, rowWhat, visibleRange, type ReviewLine } from './reviewChoices.ts'

interface ReviewListProps {
  lines: readonly ReviewLine[]
  height: number
  again: boolean
  selected: string
  ways: Readonly<Record<string, ImportWay>>
  leftOut: ReadonlySet<string>
  onSelect: (id: string) => void
  onToggle: (id: string) => void
}

/** Virtualized list of entries in the .bib file, drawing only the rows on screen. */
export function ReviewList({ lines, height, again, selected, ways, leftOut, onSelect, onToggle }: ReviewListProps) {
  const listId = useId()
  const box = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewHeight, setViewHeight] = useState(500)

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => setViewHeight(element.clientHeight || 500)
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    measure()
    return () => watch.disconnect()
  }, [])

  const rowIndexes = useMemo(() => {
    const indexes: number[] = []
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].kind === 'row') indexes.push(i)
    }
    return indexes
  }, [lines])

  const selectedPos = rowIndexes.findIndex((index) => lines[index].id === selected)
  const selectedLine = selectedPos >= 0 ? lines[rowIndexes[selectedPos]] : undefined

  const reveal = (lineIndex: number) => {
    const element = box.current
    if (!element) return
    const line = lines[lineIndex]
    // When moving up to the first row under a heading, include the heading so the group stays clear.
    const above = lineIndex > 0 && lines[lineIndex - 1].kind === 'head' ? line.top - HEAD_HEIGHT : line.top
    if (above < element.scrollTop) element.scrollTop = above
    else if (line.top + line.height > element.scrollTop + element.clientHeight) {
      element.scrollTop = line.top + line.height - element.clientHeight
    }
  }

  const moveTo = (pos: number) => {
    if (!rowIndexes.length) return
    const clamped = Math.max(0, Math.min(rowIndexes.length - 1, pos))
    const lineIndex = rowIndexes[clamped]
    onSelect(lines[lineIndex].id)
    reveal(lineIndex)
    box.current?.focus({ preventScroll: true })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === ' ') {
      event.preventDefault()
      if (selectedLine?.kind === 'row' && selectedLine.row.can) onToggle(selectedLine.row.id)
      return
    }
    const page = Math.max(1, Math.floor(viewHeight / ROW_HEIGHT) - 1)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveTo(selectedPos < 0 ? 0 : selectedPos + 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveTo(selectedPos < 0 ? 0 : selectedPos - 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      moveTo(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      moveTo(rowIndexes.length - 1)
    } else if (event.key === 'PageDown') {
      event.preventDefault()
      moveTo(selectedPos < 0 ? 0 : selectedPos + page)
    } else if (event.key === 'PageUp') {
      event.preventDefault()
      moveTo(selectedPos < 0 ? 0 : selectedPos - page)
    }
  }

  const [start, end] = visibleRange(lines, scrollTop, viewHeight)
  const shown = lines.slice(start, end)

  return (
    <div
      ref={box}
      className="review-list"
      role="listbox"
      tabIndex={0}
      aria-label="Entries of the file"
      aria-activedescendant={selected ? `${listId}-${selected}` : undefined}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      onKeyDown={onKeyDown}
    >
      <div className="review-list-inner" style={{ height }}>
        {shown.map((line) => {
          if (line.kind === 'head') {
            const head = groupHeading(line.group, again)
            return (
              <div key={line.id} className="review-head" style={{ top: line.top }}>
                <Icon name={head.icon} size={16} color={head.color} />
                <strong>{line.title}</strong>
                <span className="review-head-count cut">{line.count}</span>
              </div>
            )
          }
          const { row, group } = line
          const way = chosenWay(row, ways)
          const key = way?.key ?? row.key
          const yes = isRowIncluded(row, leftOut)
          const active = row.id === selected
          const what = rowWhat(row, ways, leftOut)
          const tip = `${yes ? 'Leave out' : 'Take'} ${key || row.title}`
          const whatClass = group === 'ask' ? 'review-what warn' : group === 'bad' ? 'review-what bad' : 'review-what'
          return (
            <div key={line.id} className={active ? 'review-row active' : 'review-row'} style={{ top: line.top }}>
              {row.can ? (
                <button
                  type="button"
                  role="checkbox"
                  className="tick"
                  tabIndex={-1}
                  aria-checked={yes}
                  aria-label={tip}
                  title={tip}
                  onClick={() => {
                    onToggle(row.id)
                    box.current?.focus({ preventScroll: true })
                  }}
                >
                  <Icon name="tick" size={14} />
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                id={`${listId}-${row.id}`}
                role="option"
                className="review-option"
                tabIndex={-1}
                aria-selected={active}
                onClick={() => {
                  onSelect(row.id)
                  box.current?.focus({ preventScroll: true })
                }}
              >
                <span className="review-title cut" title={row.title}>{row.title}</span>
                <span className="review-by cut" title={row.by}>{row.by}</span>
              </button>
              <span className="review-meta">
                <span className="review-mono cut" title={key}>{key}</span>
                <span className={`${whatClass} cut`} title={what}>{what}</span>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
