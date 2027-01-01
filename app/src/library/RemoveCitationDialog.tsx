import { useState, type FormEvent } from 'react'
import { useApp } from '../shared/app.ts'
import { Dialog } from '../shared/controls.tsx'
import type { CitedPlace } from '../shared/library/libraryEngine.ts'
import { whole } from '../shared/text.ts'

interface RemoveCitationDialogProps {
  place: CitedPlace
  totalUses: number
  bibFile: string
  onClose: () => void
}

/** Confirms removing a single citation occurrence from the paper. */
export function RemoveCitationDialog({ place, totalUses, bibFile, onClose }: RemoveCitationDialogProps) {
  const { changeLibrary, say } = useApp()
  const [busy, setBusy] = useState(false)
  const left = Math.max(0, totalUses - 1)
  const note =
    left > 0
      ? left === 1
        ? 'The other place keeps its citation.'
        : `The other ${whole(left)} places keep their citations.`
      : `This is the last place. ${place.key} stays in your library and in ${bibFile || 'refs.bib'}.`

  const remove = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const answer = await changeLibrary('remove_citation', { file: place.file, at: place.at, stamp: place.stamp })
    setBusy(false)
    if (!answer) return
    onClose()
    say(`Removed in ${place.file}, line ${place.line}. Undo brings it back.`)
  }

  return (
    <Dialog title="Remove this one citation?" width={580} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => void remove(event)}>
        <p className="library-dialog-sub" title={place.part ? `In the part ${place.part}` : undefined}>
          {place.file}, line {place.line}
        </p>
        <div className="cite-box cite-sentence">
          <span>{place.before}</span>
          <span className="gone">[{place.key}]</span>
          <span>{place.after}</span>
        </div>
        <p className="hint">{note}</p>
        <div className="foot">
          <button type="button" className="box" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="main" disabled={busy}>
            Remove it here
          </button>
        </div>
      </form>
    </Dialog>
  )
}
