import { useApp } from '../../shared/app.ts'
import { AskDialog } from '../AskDialog.tsx'
import { clock } from '../paperWords.ts'
import { CompareTextDialog } from './CompareTextDialog.tsx'
import { DownloadDialog } from './DownloadDialog.tsx'
import { LogDialog } from './LogDialog.tsx'
import { NewTextFileDialog } from './NewTextFileDialog.tsx'
import { lineDifferences } from './textDifferences.ts'
import type { Write } from './useWrite.ts'

/** The small windows of the view “Write” */
export function WriteDialogs({ write }: { write: Write }) {
  const { say, attempt, openPaperFile } = useApp()
  const { dialog, setDialog, file, files, pdf, savePdf } = write
  const { texts, pdf: compiler } = write.writing
  const close = () => setDialog(null)
  const keep = async (name: string, which: 'mine' | 'other') => {
    close()
    if (!(await attempt(async () => (await texts.keep(name, which), true)))) return
    say('Done. The other text is kept as a copy in this project.')
    void compiler.compile()
  }
  const download = async (name: string) => {
    close()
    await compiler.compile(true)
    const { failed, problem } = compiler.now()
    if (!failed && !problem) say(`${name} is on this computer now. It works offline from now on.`)
  }
  const add = async (name: string) => {
    close()
    const made = await attempt(() => texts.add(name))
    if (made) openPaperFile(made)
  }
  if (!dialog) return null
  if (dialog.kind === 'new') return <NewTextFileDialog names={files.map((one) => one.name)} onAdd={(name) => void add(name)} onClose={close} />
  if (dialog.kind === 'package') return <DownloadDialog name={dialog.name} onDownload={() => void download(dialog.name)} onClose={close} />
  if (dialog.kind === 'log') return <LogDialog log={pdf.made?.log || pdf.made?.said || ''} onClose={close} />
  if (dialog.kind === 'compare') return file?.other ? <CompareTextDialog file={file.name} changed={file.other.changed} {...lineDifferences(file.text, file.other.text)} onKeep={(which) => void keep(file.name, which)} onClose={close} /> : null
  return (
    <AskDialog title="Save the old PDF?" act="Save it" onAct={() => void savePdf()} onClose={close}>
      <p>Your paper has a mistake now, so this PDF is from {pdf.at ? clock(pdf.at) : 'before'}. It does not have your newest text.</p>
    </AskDialog>
  )
}
