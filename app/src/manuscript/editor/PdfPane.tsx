import { useState } from 'react'
import { MenuButton } from '../../shared/controls.tsx'
import { clamp } from '../../shared/figure/units.ts'
import { Icon } from '../../shared/Icon.tsx'
import type { PaperPdf } from '../../shared/manuscript/paperPdf.ts'
import { ToolButton } from '../../shared/stage/ToolButton.tsx'
import { keys } from '../../shared/text.ts'
import { useStore } from '../../shared/useStore.ts'
import { clock } from '../paperWords.ts'
import { PdfPages } from './PdfPages.tsx'

const ZOOM_STEP = 1.15
const [LEAST_ZOOM, MOST_ZOOM] = [0.3, 4]

interface PdfPaneProps {
  pdf: PaperPdf
  /** True if the paper waits for a package from the internet */
  needsPackage: boolean
  /** True if only the PDF is shown */
  alone: boolean
  /** False if there is no room for the text beside it */
  wide: boolean
  onAlone: () => void
  onLog: () => void
  onSave: () => void
}

/** The right half: the pages of the paper, and the button that makes them again */
export function PdfPane({ pdf, needsPackage, alone, wide, onAlone, onLog, onSave }: PdfPaneProps) {
  const { pdf: data, at, busy, failed, auto, made } = useStore(pdf)
  const [zoom, setZoom] = useState<number | 'width'>('width')
  const [view, setView] = useState({ pages: 0, page: 1, zoom: 1 })
  const [goTo, setGoTo] = useState<{ page: number } | null>(null)
  const [bad, setBad] = useState<{ data: Uint8Array | null; words: string } | null>(null)
  const problem = bad?.data === data ? bad?.words : ''
  const change = (times: number) => setZoom(clamp(view.zoom * times, LEAST_ZOOM, MOST_ZOOM))
  const toPage = (page: number) => page >= 1 && page <= view.pages && setGoTo({ page })
  return (
    <section className="write-pdf" aria-label="PDF">
      <div className="write-bar">
        <div className="write-compile">
          <button className="main" disabled={busy} title={`Recompile (${keys('Ctrl+Enter')})`} onClick={() => void pdf.compile()}>{busy ? 'Compiling…' : 'Recompile'}</button>
          <MenuButton
            className="main"
            label="Compile options"
            items={[
              { text: 'Compile when I stop typing', chosen: auto, run: () => pdf.setAuto(!auto) },
              { text: 'Show the LaTeX log', off: !made, run: onLog },
              { text: 'Save the PDF…', off: !data, run: onSave },
            ]}
          >
            <Icon name="down" size={14} />
          </MenuButton>
        </div>
        <button className="tool" title="Save the PDF" aria-label="Save the PDF" disabled={!data} onClick={onSave}><Icon name="save" /></button>
        <span className="project-space" />
        {wide ? <ToolButton text={alone ? 'Show the text too' : 'Only the PDF'} icon="larger" on={alone} run={onAlone} /> : <button className="box" onClick={onAlone}>Show the text</button>}
      </div>
      <div className="write-bar">
        <button className="tool" title="Earlier page" aria-label="Earlier page" disabled={view.page <= 1} onClick={() => toPage(view.page - 1)}><Icon name="up" /></button>
        <span className="write-pages">{view.pages ? `${view.page} / ${view.pages}` : '–'}</span>
        <button className="tool" title="Next page" aria-label="Next page" disabled={view.page >= view.pages} onClick={() => toPage(view.page + 1)}><Icon name="down" /></button>
        <span className="project-space" />
        <ToolButton text="Smaller" icon="minus" run={() => change(1 / ZOOM_STEP)} />
        <button className="write-zoom" title="Fit the width" onClick={() => setZoom('width')}>{Math.round(view.zoom * 100)}%</button>
        <ToolButton text="Larger" icon="plus" run={() => change(ZOOM_STEP)} />
      </div>
      {failed && data && at && (
        <div className="write-note" role="status"><Icon name="clock" /><span><strong>This is the old PDF, from {clock(at)}.</strong> {needsPackage ? 'Your paper needs one more package.' : 'Correct the mistake to see your new text.'}</span></div>
      )}
      {data && !problem ? (
        <PdfPages data={data} zoom={zoom} old={failed} goTo={goTo} onView={setView} onProblem={(words) => setBad({ data, words })} />
      ) : (
        <div className="write-no-pdf" role="status">{problem || (busy ? 'Making the first PDF…' : failed ? 'There is no PDF yet. Correct the mistake to see your paper.' : 'There is no PDF yet. Press Recompile.')}</div>
      )}
    </section>
  )
}
