import { useState } from 'react'
import { Dialog } from '../../shared/controls.tsx'
import { AskDialog } from '../AskDialog.tsx'
import { DifferenceTable } from '../editor/DifferenceTable.tsx'
import { DownloadDialog } from '../editor/DownloadDialog.tsx'
import { LogDialog } from '../editor/LogDialog.tsx'
import { PdfPages } from '../editor/PdfPages.tsx'
import { lineDifferences } from '../editor/textDifferences.ts'
import { clock } from '../paperWords.ts'
import { rawName } from './submissionWords.ts'
import type { OpenSubmission } from './useSubmission.ts'

/** The small windows of the view “Submission” */
export function SubmissionDialogs({ submission }: { submission: OpenSubmission }) {
  const { dialog, setDialog, about, build, save, download } = submission
  const close = () => setDialog(null)
  if (!dialog || !about) return null
  if (dialog.kind === 'log') return <LogDialog log={build?.log ?? ''} onClose={close} />
  if (dialog.kind === 'package') return <DownloadDialog name={dialog.name} onDownload={() => void download(dialog.name)} onClose={close} />
  if (dialog.kind === 'pdf') return <ZipPdfDialog pdf={dialog.pdf} onClose={close} />
  if (dialog.kind === 'change') {
    return (
      <Dialog title={`What changed in ${dialog.file}`} width={760} onClose={close}>
        <div className="paper-scroll"><DifferenceTable {...lineDifferences(dialog.old, dialog.new)} first={about.ready ? `In the ZIP from ${clock(new Date(about.ready.at))}` : 'In the ZIP'} second="Now" /></div>
        <div className="foot"><button type="button" className="main big" onClick={close}>Close</button></div>
      </Dialog>
    )
  }
  return (
    <AskDialog title="Save a ZIP that is not compiled?" act="Save it anyway…" onAct={() => void save(false)} onClose={close}>
      <p>All other checks are fine. But nobody knows yet if this ZIP makes a PDF without your computer.</p>
      <p>The name of the file says it too: {rawName(about.name)}</p>
    </AskDialog>
  )
}

/** The PDF that the ZIP made, not the one of the folder */
function ZipPdfDialog({ pdf, onClose }: { pdf: Uint8Array; onClose: () => void }) {
  const [view, setView] = useState({ pages: 0, page: 1 })
  const [problem, setProblem] = useState('')
  return (
    <Dialog title="The PDF from this ZIP" width={820} onClose={onClose}>
      <p className="dialog-text">{problem || (view.pages ? `Page ${view.page} of ${view.pages}` : 'Opening the PDF…')}</p>
      <div className="submit-pdf">{!problem && <PdfPages data={pdf} zoom="width" old={false} goTo={null} onView={setView} onProblem={setProblem} />}</div>
      <div className="foot"><button type="button" className="main big" onClick={onClose}>Close</button></div>
    </Dialog>
  )
}
