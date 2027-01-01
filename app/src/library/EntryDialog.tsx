import { Dialog } from '../shared/controls.tsx'
import { askLibrary, type LibraryItem } from '../shared/library/libraryEngine.ts'
import { useAnswer } from '../shared/useAnswer.ts'
import { useCopyText } from '../shared/useCopyText.ts'

interface EntryDialogProps {
  item: LibraryItem
  stamp: number
  bibFile: string
  onClose: () => void
}

/** Shows the BibTeX entry of an item with a Copy button. */
export function EntryDialog({ item, stamp, bibFile, onClose }: EntryDialogProps) {
  const copyText = useCopyText()
  const { value, problem, busy } = useAnswer(`${item.id}\0${stamp}`, (signal) =>
    askLibrary('library_item', { item: item.id }, signal),
  )
  const details = value && value.id === item.id ? value : null
  const subtitle = details?.file
    ? `It stands like this in ${details.file}.`
    : `It goes into ${bibFile || 'refs.bib'} when you cite this item.`

  return (
    <Dialog title={`The BibTeX entry of ${item.key}`} width={620} onClose={onClose}>
      <p className="library-dialog-sub">{subtitle}</p>
      <pre className="cite-entry library-entry-pre" tabIndex={0}>
        {details?.entry || (busy ? 'Reading…' : problem)}
      </pre>
      <div className="foot">
        <button
          type="button"
          className="box"
          disabled={!details?.entry}
          onClick={() => details && copyText(details.entry, 'The entry is copied.')}
        >
          Copy
        </button>
        <button type="button" className="main" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  )
}
