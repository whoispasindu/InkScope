import { Dialog } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import type { PaperReview } from '../shared/manuscript/paperEngine.ts'
import { numbersAndFigures } from './paperWords.ts'

/** The steps to bring the numbers to Overleaf, and the newest text back */
export function OverleafDialog({ review, onSave, onZip, onClose }: { review: PaperReview; onSave: () => void; onZip: () => void; onClose: () => void }) {
  const now = review.versions.at(-1)
  return (
    <Dialog title="Use this paper in Overleaf" width={590} onClose={onClose}>
      <div className="paper-scroll">
        {review.causes.length > 0 && <p className="paper-typed"><Icon name="warn" /><span>Some changes wait for your review. They are not in this folder yet.</span></p>}
        <h3>Send the numbers to Overleaf</h3>
        <ol>
          <li>Save the folder <span className="mono">generated</span> on this computer.{now && ` It has version ${now.number}: ${numbersAndFigures(Object.keys(now.numbers).length, Object.keys(now.figures).length)}.`}</li>
          <li>In Overleaf, delete the old folder <span className="mono">generated</span>.</li>
          <li>Click Upload there, and drag the new folder into the window.</li>
        </ol>
        <button className="box" onClick={onSave}><Icon name="save" size={16} />Save the folder…</button>
        <h3>Bring the newest text here</h3>
        <p>Your coauthors change the text in Overleaf. Download the project there as a ZIP file and open it here. InkScope then finds every linked number again, also in sentences that were reworded.</p>
        <button className="box" onClick={onZip}><Icon name="import" size={16} />Open a newer ZIP…</button>
        <p className="paper-tip"><Icon name="link" color="var(--link)" /><span>Does your Overleaf plan sync with Dropbox or Git? Then link that folder, and you can skip these steps.</span></p>
      </div>
      <div className="foot"><button className="main big" onClick={onClose}>Close</button></div>
    </Dialog>
  )
}
