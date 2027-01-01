import { Dialog } from '../shared/controls.tsx'

const PROGRAMS: readonly (readonly [string, string])[] = [
  ['Zotero', 'File, Export Library, then choose the format BibTeX.'],
  ['Mendeley', 'Select your references, then File, Export, BibTeX.'],
  ['EndNote', 'File, Export, then choose the output style BibTeX Export.'],
  ['JabRef', 'Your library is already a .bib file. Choose it directly.'],
]

/** Explains how to export a .bib file from common reference managers. */
export function HowToExportDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to get a .bib file" width={560} onClose={onClose}>
      <div className="library-how-list">
        {PROGRAMS.map(([name, steps]) => (
          <div key={name} className="library-how-row">
            <strong>{name}</strong>
            <span>{steps}</span>
          </div>
        ))}
      </div>
      <p className="hint">
        InkScope reads the file on your computer. It does not sign in to these programs and does not use the internet.
      </p>
      <div className="foot">
        <button type="button" className="main" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  )
}
