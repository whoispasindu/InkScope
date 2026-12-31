import { Segments } from '../../shared/controls.tsx'
import '../../shared/graph/panel/panel.css'
import { useExport } from '../exportContext.ts'
import { FigurePane } from './FigurePane.tsx'
import { FilesPane } from './FilesPane.tsx'

const PANES = [
  ['files', 'Files'],
  ['figure', 'Figure'],
] as const

/** Right settings panel of the Export screen with Files and Figure tabs. */
export function ExportSettings() {
  const { pane, setPane } = useExport()

  return (
    <aside className="panel" aria-label="Export settings">
      <h2>Export Settings</h2>
      <div className="plot-tabs">
        <Segments value={pane} options={PANES} label="Settings for" onChange={setPane} />
      </div>
      <div className="plot-panel-scroll">{pane === 'files' ? <FilesPane /> : <FigurePane />}</div>
    </aside>
  )
}
