import { ReportWarning } from '../shared/report/ReportWarning.tsx'
import { Icon } from '../shared/Icon.tsx'
import './editor/editorWindows.css'

const PROMISES = [
  { icon: 'pen', title: 'Your text stays yours.', text: 'InkScope changes your files only when you type in them here. They are normal files on your computer.' },
  { icon: 'eye', title: 'Nothing changes in secret.', text: 'You see the old and the new value of every number, and you approve it.' },
  { icon: 'lock', title: 'It works offline.', text: 'The PDF is made on your computer. Your paper is not sent anywhere.' },
] as const

/** The Manuscript tab of a project without a paper */
export function StartPaper({ problem, onNew, onFolder, onZip }: { problem: string; onNew: () => void; onFolder: () => void; onZip: () => void }) {
  return (
    <div className="report-scroll" tabIndex={0} role="region" aria-label="Your paper">
      <div className="paper-start">
        <h2>Your paper</h2>
        <p>Write your LaTeX paper here, with numbers and graphs that come from your data. When you correct a value, InkScope shows everything that changes, and you approve it.</p>
        {problem && <ReportWarning text={problem} />}
        <div className="paper-ways editor-ways">
          <button className="box" onClick={onNew}>
            <Icon name="pen" size={24} color="var(--icon-blue)" />
            <strong>Start a new paper</strong>
            <span>InkScope makes the first file for you. Choose one or two columns.</span>
          </button>
          <button className="box" onClick={onFolder}>
            <Icon name="folder" size={24} color="var(--icon-blue)" />
            <strong>Choose a folder</strong>
            <span>A folder with your .tex files. It can be a folder that Git or Dropbox syncs.</span>
          </button>
          <button className="box" onClick={onZip}>
            <Icon name="zip" size={24} color="var(--icon-blue)" />
            <strong>Open a ZIP from Overleaf</strong>
            <span>InkScope keeps a copy of it in this project.</span>
          </button>
        </div>
        <ul className="paper-list">
          {PROMISES.map(({ icon, title, text }) => <li key={title}><Icon name={icon} color="var(--icon-table)" /><span><strong>{title}</strong> {text}</span></li>)}
        </ul>
      </div>
    </div>
  )
}
