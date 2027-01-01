import { ReportWarning } from '../shared/report/ReportWarning.tsx'
import { Icon } from '../shared/Icon.tsx'

const PROMISES = [
  { icon: 'pen', title: 'Your text stays yours.', text: 'InkScope reads your files. It writes only in one folder, called generated.' },
  { icon: 'eye', title: 'Nothing changes in secret.', text: 'You see the old and the new value of everything, and you approve it.' },
  { icon: 'lock', title: 'It works offline.', text: 'Your paper is not sent anywhere.' },
] as const

/** The Manuscript tab of a project without a paper */
export function StartPaper({ problem, onFolder, onZip }: { problem: string; onFolder: () => void; onZip: () => void }) {
  return (
    <div className="report-scroll" tabIndex={0} role="region" aria-label="Link your paper">
      <div className="paper-start">
        <h2>Link your paper</h2>
        <p>When you correct a value, InkScope shows every number, table, caption and figure that changes in your LaTeX paper. The paper changes only after you approve it.</p>
        {problem && <ReportWarning text={problem} />}
        <div className="paper-ways">
          <button className="box" onClick={onFolder}>
            <Icon name="folder" size={24} color="var(--icon-blue)" />
            <strong>Choose a folder</strong>
            <span>A folder with your .tex files on this computer. It can be a folder that Git or Dropbox syncs.</span>
          </button>
          <button className="box" onClick={onZip}>
            <Icon name="zip" size={24} color="var(--icon-blue)" />
            <strong>Open a ZIP from Overleaf</strong>
            <span>In Overleaf, download the source as a ZIP file. InkScope keeps a copy of it in this project.</span>
          </button>
        </div>
        <ul className="paper-list">
          {PROMISES.map(({ icon, title, text }) => <li key={title}><Icon name={icon} color="var(--icon-table)" /><span><strong>{title}</strong> {text}</span></li>)}
        </ul>
      </div>
    </div>
  )
}
