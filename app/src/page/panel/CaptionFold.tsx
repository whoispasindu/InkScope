import { useMemo, useState } from 'react'
import { Fold } from '../../shared/controls.tsx'
import { useCopyText } from '../../shared/useCopyText.ts'
import { pageCaption } from '../pageCaption.ts'
import { usePage } from '../pageContext.ts'

/** Figure caption fold: automatic or user-edited caption with copy and reset. */
export function CaptionFold() {
  const copyText = useCopyText()
  const { figure, drawn, changeFigure } = usePage()
  const auto = useMemo(() => (drawn ? pageCaption(drawn) : ''), [drawn])
  const saved = figure.caption ?? auto
  const [draft, setDraft] = useState<string | null>(null)
  const [lastSaved, setLastSaved] = useState(saved)
  if (lastSaved !== saved) {
    setLastSaved(saved)
    setDraft(null)
  }

  const commit = () => {
    if (draft === null) return
    const next = draft.trim() === '' || draft === auto ? null : draft
    setDraft(null)
    if (next !== figure.caption) changeFigure({ caption: next })
  }

  return (
    <Fold title="Figure caption">
      <textarea
        className="page-caption"
        aria-label="Figure caption"
        rows={5}
        data-saved={draft === null ? '' : undefined}
        value={draft ?? saved}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setDraft(null)
        }}
      />
      <div className="page-caption-actions">
        <button type="button" className="box" onClick={() => copyText(draft ?? saved)}>
          Copy
        </button>
        {figure.caption !== null && (
          <button
            type="button"
            className="box"
            onClick={() => {
              setDraft(null)
              changeFigure({ caption: null })
            }}
          >
            Write it again
          </button>
        )}
      </div>
      <p className="hint">
        {figure.caption === null
          ? 'InkScope writes this from the graphs, and keeps it up to date. You can change it.'
          : 'This is your own text. It does not change when a graph changes.'}
      </p>
    </Fold>
  )
}
