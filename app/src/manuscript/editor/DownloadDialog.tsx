import { Dialog } from '../../shared/controls.tsx'
import './editorWindows.css'

/** Asks before downloading a missing LaTeX package from the internet. */
export function DownloadDialog({ name, onDownload, onClose }: { name: string; onDownload: () => void; onClose: () => void }) {
  return (
    <Dialog title={`Download the package ${name}?`} width={540} onClose={onClose}>
      <p className="dialog-text">InkScope comes with the LaTeX packages that most papers use. This one is not among them, so it must come from the internet once. After that it works offline.</p>
      <div className="paper-scroll">
        <dl className="editor-facts">
          <div>
            <dt>From</dt>
            <dd>data1b.fullyjustified.net, the package server of Tectonic</dd>
          </div>
          <div>
            <dt>What is sent</dt>
            <dd>Only the names of the missing package files. Your paper stays here.</dd>
          </div>
          <div>
            <dt>Size</dt>
            <dd>Usually less than 1 MB</dd>
          </div>
        </dl>
      </div>
      <div className="foot">
        <button type="button" className="box big" onClick={onClose}>Not now</button>
        <button type="button" className="main big" onClick={onDownload}>Download</button>
      </div>
    </Dialog>
  )
}
