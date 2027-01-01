import { useMemo, useState } from 'react'
import { useApp } from '../../shared/app.ts'
import { Dialog, Switch } from '../../shared/controls.tsx'
import type { ChosenFile } from '../../shared/engine.ts'
import { askLibrary, type ImportReview as ImportReviewData, type ImportRow, type ImportWay } from '../../shared/library/libraryEngine.ts'
import type { LibraryGroup } from '../../shared/library/libraryView.ts'
import { day, many, whole } from '../../shared/text.ts'
import { useAnswer } from '../../shared/useAnswer.ts'
import { ReviewDetails } from './ReviewDetails.tsx'
import { ReviewList } from './ReviewList.tsx'
import { changedWays, countChanges, defaultCollection, initialLeftOut, paperNote, reviewLines } from './reviewChoices.ts'
import './review.css'

/** Reads a .bib file and lets the user review every entry before importing into the library. */
export function ImportReview({ file, onClose }: { file: ChosenFile; onClose: () => void }) {
  const { value: review, problem, busy } = useAnswer(file.id, (signal) => askLibrary('review_import', { file: file.id }, signal))

  if (busy || (!review && !problem)) {
    return (
      <Dialog key="reading" title={`Reading ${file.name}…`} width={440} onClose={onClose}>
        <div className="foot">
          <button type="button" className="box big" onClick={onClose}>Cancel</button>
        </div>
      </Dialog>
    )
  }

  if (problem || !review) {
    return (
      <Dialog key="problem" title={`Cannot import “${file.name}”`} width={440} onClose={onClose}>
        <p className="dialog-text">{problem}</p>
        <div className="foot">
          <button type="button" className="main big" onClick={onClose}>Close</button>
        </div>
      </Dialog>
    )
  }

  return <LoadedReview key={`${file.id}:${review.stamp}`} file={file} review={review} onClose={onClose} />
}

function LoadedReview({ file, review, onClose }: { file: ChosenFile; review: ImportReviewData; onClose: () => void }) {
  const { library, changeLibrary, setLibraryView, say, waiting } = useApp()
  const { lines, height } = useMemo(() => reviewLines(review), [review])
  const firstRow = useMemo(() => lines.find((line) => line.kind === 'row')?.id ?? '', [lines])
  const [selected, setSelected] = useState(firstRow)
  const [ways, setWays] = useState<Record<string, ImportWay>>({})
  const [leftOut, setLeftOut] = useState(() => initialLeftOut(review))
  const [collection, setCollection] = useState(() => defaultCollection(review.name))
  const [withTags, setWithTags] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const selectedRow = useMemo(() => {
    const found = lines.find((line) => line.kind === 'row' && line.id === selected)
    return found?.kind === 'row' ? found.row : null
  }, [lines, selected])

  const count = useMemo(() => countChanges(review, ways, leftOut), [review, ways, leftOut])
  const safeText = useMemo(() => paperNote(review, ways, leftOut, library?.file ?? ''), [review, ways, leftOut, library?.file])

  const entries = `${whole(review.count)} ${review.count === 1 ? 'entry' : 'entries'}`
  const when = review.at ? day(review.at) : ''
  const compared = when ? (when === 'Today' || when === 'Yesterday' ? ` ${when.toLowerCase()}` : ` on ${when}`) : ''
  const subtitle = review.again
    ? `${entries}. InkScope compares them with the last import${compared}.`
    : `${entries}. Nothing is imported before you press the button.`
  const title = review.again ? `Import “${review.name}” again` : `Import “${review.name}”`
  const buttonText = count ? `${review.again ? 'Update' : 'Import'} ${many(count, 'item')}` : 'Nothing to import'
  const emptyText = review.same > 0 ? 'All entries are the same as at the last import.' : 'This file has no entries.'

  const toggleRow = (id: string) => {
    setSelected(id)
    setLeftOut((now) => {
      const next = new Set(now)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const chooseWay = (row: ImportRow, way: ImportWay) => {
    setWays((now) => {
      const next = { ...now }
      if (row.ways[0]?.id === way) delete next[row.id]
      else next[row.id] = way
      return next
    })
  }

  const submit = async () => {
    if (!count || waiting > 0 || submitting) return
    setSubmitting(true)
    const trimmed = review.again ? '' : collection.trim()
    const done = await changeLibrary('import_references', {
      file: file.id,
      stamp: review.stamp,
      ways: changedWays(review, ways),
      left_out: [...leftOut],
      collection: trimmed,
      with_tags: withTags,
    })
    if (!done) {
      setSubmitting(false)
      return
    }

    let group: LibraryGroup = 'all'
    if (trimmed && done.added > 0) {
      const wanted = trimmed.toLowerCase()
      const existing = library?.collections.find((one) => one.name.toLowerCase() === wanted)
      if (existing) group = existing.id
      else {
        const fresh = await askLibrary('library', {}).catch(() => null)
        group = fresh?.collections.find((one) => one.name.toLowerCase() === wanted)?.id ?? 'all'
      }
    }

    setSubmitting(false)
    onClose()
    setLibraryView((now) => ({
      ...now,
      group,
      tag: '',
      words: '',
      picked: done.items.length ? done.items : now.picked,
    }))
    say(review.again ? 'Done. No citation key changed.' : `${many(done.added, 'item')} imported. Your paper did not change.`)
  }

  return (
    <Dialog title={title} width={1120} onClose={onClose}>
      <p className="dialog-text review-intro">{subtitle}</p>
      <div className="review-shell">
        <div className="review-body">
          <ReviewList
            lines={lines}
            height={height}
            again={review.again}
            selected={selected}
            ways={ways}
            leftOut={leftOut}
            onSelect={setSelected}
            onToggle={toggleRow}
          />
          <ReviewDetails row={selectedRow} ways={ways} emptyText={emptyText} onChooseWay={chooseWay} />
        </div>
        <div className="review-foot">
          {!review.again && (
            <>
              <label className="review-coll">
                Collection
                <input
                  value={collection}
                  maxLength={80}
                  onChange={(event) => setCollection(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void submit()
                  }}
                />
              </label>
              <span className="review-tags">
                <Switch on={withTags} label="Keywords become tags" onChange={setWithTags} />
                Keywords become tags
              </span>
            </>
          )}
          <span className="review-safe">{safeText}</span>
          <span className="review-actions">
            <button type="button" className="box big" onClick={onClose}>Cancel</button>
            <button type="button" className="main big" disabled={!count || waiting > 0 || submitting} onClick={() => void submit()}>{buttonText}</button>
          </span>
        </div>
      </div>
    </Dialog>
  )
}
