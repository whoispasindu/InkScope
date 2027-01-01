import { useState, type FormEvent } from 'react'
import { useApp } from '../shared/app.ts'
import { Dialog } from '../shared/controls.tsx'
import { askLibrary, type LibraryItem, type PlaceToCite } from '../shared/library/libraryEngine.ts'
import { many } from '../shared/text.ts'
import { useAnswer } from '../shared/useAnswer.ts'

interface CiteDialogProps {
  items: readonly LibraryItem[]
  hasPaper: boolean
  onClose: () => void
}

/** Previews and inserts citations for one or more items at the current paper cursor. */
export function CiteDialog({ items, hasPaper, onClose }: CiteDialogProps) {
  const { paperCursor, changeLibrary, showPaper, say } = useApp()
  const [cursor] = useState(() => (hasPaper ? paperCursor() : null))
  const [submitting, setSubmitting] = useState(false)
  const itemIds = items.map((item) => item.id)
  const key = hasPaper && cursor ? `${cursor.file}\0${cursor.at}\0${itemIds.join(',')}` : ''

  const { value: place, problem, busy } = useAnswer(key, async (signal) => {
    if (!hasPaper || !cursor) return null
    return askLibrary('look_at_place', { items: itemIds, file: cursor.file, at: cursor.at }, signal)
  })

  const title = items.length === 1 ? `Cite ${items[0].key} in the paper` : `Cite ${many(items.length, 'item')} in the paper`

  if (!hasPaper) {
    return (
      <Dialog title={title} width={520} onClose={onClose}>
        <p className="dialog-text">Link or start a paper on the Manuscript tab first. Then you can cite items from your library.</p>
        <div className="foot">
          <button type="button" className="box" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="main"
            onClick={() => {
              onClose()
              showPaper('write')
            }}
          >
            Open Manuscript
          </button>
        </div>
      </Dialog>
    )
  }

  const chooseAnother = () => {
    onClose()
    showPaper('write')
    say('Click where the citation goes. Then press the button “Cite from your library”.')
  }

  const citeHere = async (event: FormEvent) => {
    event.preventDefault()
    if (!cursor || !place || place.already || problem || busy || submitting) return
    setSubmitting(true)
    const answer = await changeLibrary('cite_items', { items: itemIds, file: cursor.file, at: cursor.at })
    setSubmitting(false)
    if (!answer) return
    onClose()
    say(`Cited in ${cursor.file}, line ${answer.line}. Undo takes it back.`)
  }

  const explanation = place ? explanationFor(place) : ''
  const canCite = Boolean(cursor && place && !place.already && !problem && !busy && !submitting)

  return (
    <Dialog title={title} width={580} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => void citeHere(event)}>
        {cursor && place && (
          <p className="library-dialog-sub">
            It goes to your cursor: {cursor.file}, line {place.line}.
          </p>
        )}
        {!cursor && (
          <p className="library-dialog-sub">Open your paper on the Manuscript tab and click where the citation goes.</p>
        )}
        {problem ? (
          <p className="warning" role="alert">
            {problem}
          </p>
        ) : cursor && busy && !place ? (
          <p className="library-muted">Checking your paper…</p>
        ) : (
          place && <CitePreview place={place} />
        )}
        {explanation && <p className="hint">{explanation}</p>}
        <div className="foot">
          <button type="button" className="box" onClick={chooseAnother}>
            Choose another place
          </button>
          <button type="button" className="box" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="main" disabled={!canCite}>
            Cite here
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function CitePreview({ place }: { place: PlaceToCite }) {
  const added = place.keys.join(', ')
  if (place.joins) {
    const endMatch = place.before.match(/(\[[^\]]*)\]$/)
    if (endMatch) {
      const prefix = place.before.slice(0, endMatch.index)
      return (
        <div className="cite-box cite-sentence">
          <span>{prefix}</span>
          <span className="here">
            {endMatch[1]}
            {added && (
              <>
                {', '}
                <span className="new">{added}</span>
              </>
            )}
            ]
          </span>
          <span>{place.after}</span>
        </div>
      )
    }
    const openMatch = place.after.startsWith(']') ? place.before.match(/(\[[^\]]*)$/) : null
    if (openMatch) {
      const prefix = place.before.slice(0, openMatch.index)
      return (
        <div className="cite-box cite-sentence">
          <span>{prefix}</span>
          <span className="here">
            {openMatch[1]}
            {added && (
              <>
                {', '}
                <span className="new">{added}</span>
              </>
            )}
            ]
          </span>
          <span>{place.after.slice(1)}</span>
        </div>
      )
    }
  }
  return (
    <div className="cite-box cite-sentence">
      <span>{place.before}</span>
      {added && <span className="new">[{added}]</span>}
      <span>{place.after}</span>
    </div>
  )
}

function explanationFor(place: PlaceToCite): string {
  if (place.already) return 'It is already cited at this place.'
  const parts: string[] = []
  if (place.joins) {
    parts.push(`There is already a citation at this place, so InkScope puts ${place.keys.length > 1 ? 'them' : 'it'} in the same brackets.`)
  }
  if (place.entries.length > 0) {
    parts.push(`It also adds ${place.entries.length > 1 ? 'the entries' : 'the entry'} to ${place.file || 'refs.bib'}.`)
  }
  if (place.adds_list) {
    parts.push('Your paper has no list of references yet. InkScope adds it at the end.')
  }
  return parts.join(' ')
}
