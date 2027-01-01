import { useState } from 'react'
import { Dialog, Select } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import type { FoundPaper } from '../shared/manuscript/paperEngine.ts'
import { joinWords, many } from '../shared/text.ts'
import { useCopyText } from '../shared/useCopyText.ts'
import { INPUT_LINE } from './paperWords.ts'

const MOST_NAMES = 4

/** Shows what InkScope found in a folder or ZIP file, before it is linked. */
export function LinkPaperDialog({ found, before, onLink, onClose }: { found: FoundPaper; before: string; onLink: (main: string) => void; onClose: () => void }) {
  const copyText = useCopyText()
  const [main, setMain] = useState((found.mains.find((item) => item.name === before) ?? found.mains[0]).name)
  const loads = found.mains.find((item) => item.name === main)!.loads
  const names = found.files.length > MOST_NAMES ? [...found.files.slice(0, MOST_NAMES - 1), `${found.files.length - MOST_NAMES + 1} more`] : found.files
  return (
    <Dialog title="Link this paper?" width={590} onClose={onClose}>
      <p className="dialog-text paper-break">{found.folder}{found.source === 'copy' && ', copied into this project'}</p>
      <div className="paper-scroll">
        <label className="row">Main file<Select value={main} options={found.mains.map((item) => [item.name, item.name] as const)} onChange={setMain} /></label>
        <ul className="paper-list">
          <li><Icon name="okay" color="var(--icon-table)" /><span>Found {many(found.files.length, 'text file')}: {joinWords(names)}.</span></li>
          <li><Icon name="folder" color="var(--icon-folder)" /><span>InkScope adds a folder named generated next to {main}.</span></li>
          <li>{loads ? <Icon name="okay" color="var(--icon-table)" /> : <Icon name="warn" color="var(--text-warn)" />}<span>{main} {loads ? 'already loads the linked numbers.' : 'does not load the linked numbers yet.'}</span></li>
        </ul>
        {!loads && (
          <>
            <p className="paper-line-text">Put this line in <strong>{main}</strong>, before <span className="mono">\begin{'{document}'}</span>. InkScope does not write in your files, so please add it yourself.</p>
            <div className="paper-line"><span className="mono">{INPUT_LINE}</span><button className="box" onClick={() => copyText(INPUT_LINE)}><Icon name="copy" size={15} />Copy</button></div>
          </>
        )}
      </div>
      <div className="foot">
        <button className="box big" onClick={onClose}>Cancel</button>
        <button className="main big" onClick={() => onLink(main)}>Link this paper</button>
      </div>
    </Dialog>
  )
}
