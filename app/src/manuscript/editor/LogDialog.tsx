import { Dialog } from '../../shared/controls.tsx'
import { useCopyText } from '../../shared/useCopyText.ts'
import './editorWindows.css'

const MOST_LETTERS = 200_000

/** Shows the full output of LaTeX, and lets the author copy all of it. */
export function LogDialog({ log, onClose }: { log: string; onClose: () => void }) {
  const copyText = useCopyText()
  const trimmed = log.length > MOST_LETTERS
  const shown = trimmed ? log.slice(-MOST_LETTERS) : log
  return (
    <Dialog title="What LaTeX said" width={680} onClose={onClose}>
      {trimmed && <p className="hint">Only the end of the log is shown.</p>}
      <pre className="editor-log" tabIndex={0}>{log.trim() ? shown : 'LaTeX wrote nothing.'}</pre>
      <div className="foot">
        <button type="button" className="box big" onClick={() => copyText(log)}>Copy</button>
        <button type="button" className="main big" onClick={onClose}>Close</button>
      </div>
    </Dialog>
  )
}
