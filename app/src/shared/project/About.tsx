import { version } from '../../../package.json'
import { askApp } from '../engine.ts'
import { Dialog } from '../controls.tsx'
import './project.css'

/** The version, what the app cannot do yet, and its licence. */
export function About({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title={`InkScope ${version}`} width={480} onClose={onClose}>
      <div className="about">
        <p>An early preview of a free, private research app. Everything stays on your computer.</p>
        <p>
          <strong>Not ready yet:</strong> statistical tests, curve fitting, box plots, writing a paper and references. Keep your original data files, and check important figures before you publish them.
        </p>
        <p>InkScope is open source under the GNU General Public License, version 3. It comes without any warranty. It is not connected to Inkscape, the drawing program.</p>
      </div>
      <div className="foot">
        <button type="button" className="box" onClick={() => void askApp('showLicences')}>
          Show the licences
        </button>
        <button type="button" className="main" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  )
}
