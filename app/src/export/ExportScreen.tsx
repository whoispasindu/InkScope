import { useEffect, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { CheckBar, type Check } from '../shared/CheckBar.tsx'
import { askApp, type Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import '../shared/project/project.css'
import { useZoom } from '../shared/stage/useZoom.ts'
import { ZoomStatus } from '../shared/stage/ZoomStatus.tsx'
import { isCommand, keys, many } from '../shared/text.ts'
import { TitleBar } from '../shared/TitleBar.tsx'
import { useAnswer } from '../shared/useAnswer.ts'
import { useSidePanels } from '../shared/useSidePanels.ts'
import './export.css'
import { exportChecks, exportGoodText, type ExportAction } from './exportChecks.ts'
import { ExportContext } from './exportContext.ts'
import { ExportDialog } from './ExportDialog.tsx'
import { exportPlan } from './exportPlan.ts'
import { FigureList } from './FigureList.tsx'
import { dimensionsOf, paperSizeText } from './filesToMake.ts'
import { FileTable } from './FileTable.tsx'
import { ExportSettings } from './panel/ExportSettings.tsx'
import { Preview } from './Preview.tsx'
import { useExportChoices } from './useExportChoices.ts'
import { useExportJob } from './useExportJob.ts'
import { previewDpi, useFinalFigure } from './useFinalFigure.ts'
import { useTickedFigures } from '../shared/figure/useTickedFigures.ts'

/** In a lower window the list of files starts hidden, so the figure has room. */
const ROOM_FOR_FILES = 760

/** Shows the final figure, and saves the ticked figures as files. */
export function ExportScreen({ project }: { project: Project }) {
  const { exporting, show, attempt } = useApp()
  const choices = useExportChoices(project, exporting)
  const { showLeft, showRight, leftCovers, setLeft, setRight, toggleLeft, toggleRight } = useSidePanels()
  const [pane, setPane] = useState<'files' | 'figure'>('files')
  const [nameFocusKey, setNameFocusKey] = useState(0)
  const [dock, setDock] = useState(() => window.innerHeight >= ROOM_FOR_FILES)
  const [exports, setExports] = useState(0)
  const { job, start, stop, close, ...jobActions } = useExportJob(() => setExports((now) => now + 1))

  const { openId, openItem, folder } = choices
  const ticked = useTickedFigures(project, choices.items.filter((item) => choices.ticked[item.id] || item.id === openId).map((item) => item.id), choices.widths)
  const open = ticked.prepared[openId] ?? null
  const plan = exportPlan(choices, ticked)

  const openSize = openItem ? dimensionsOf(openItem, choices.widthOf(openId), open?.figure ?? null) : { width: 120, height: 84 }
  const zoom = useZoom({ width: openSize.width, height: openSize.height ?? openSize.width })
  const final = useFinalFigure(open, choices.widthOf(openId), previewDpi(zoom.zoom), choices.transparent)
  const drawing = ticked.busy || final.busy

  const names = plan.files.map((file) => file.name)
  const { value: look } = useAnswer(JSON.stringify([folder.id, exports, names]), () => askApp('lookForFiles', { folder: folder.id, names }))

  const goBack = () => show(project.figures.some((figure) => figure.id === openId) ? 'page' : 'graph')
  const canExport = plan.request !== null && !job
  const startExport = () => {
    if (canExport) start({ request: plan.request!, files: plan.files, folderText: folder.text })
  }
  const chooseFolder = () =>
    void attempt(() => askApp('chooseExportFolder')).then((chosen) => {
      if (chosen) choices.set({ folder: { id: chosen.id, text: chosen.folder } })
    })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (job || event.defaultPrevented) return
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement
      if (event.key === 'Escape' && !typing) goBack()
      else if (isCommand(event) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'e') startExport()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const repair = (action: ExportAction) => {
    if (action.id === 'show-figures') setLeft(true)
    else if (action.id === 'use-pdf') choices.usePdfOnly()
    else if (action.id === 'use-180') choices.setWidth(action.figureId, 180)
    else if (action.id === 'use-600-dpi') choices.set({ dpi: 600 })
    else if (action.id === 'use-white') choices.set({ transparent: false })
    else {
      choices.set({ openId: action.figureId })
      setPane('files')
      setRight(true)
      if (leftCovers) setLeft(false)
      setNameFocusKey((now) => now + 1)
    }
  }
  const checks = exportChecks({
    ticked: plan.checked, types: choices.types, dpi: choices.dpi, transparent: choices.transparent, openId, openFigure: open?.figure ?? null,
    openFinal: final.findings, pane, showLeft, showRight,
  }).map(({ text, action }): Check => ({ text, actions: action && [{ text: action.text, run: () => repair(action) }] }))

  const goText = plan.files.length ? `Export ${many(plan.files.length, 'file')}` : 'Export'
  const statusText = `${many(plan.files.length, 'file')} from ${many(plan.items.length, 'figure')}`
  const toggleDock = () => setDock(!dock)

  return (
    <ExportContext value={{ choices, prepared: ticked.prepared, open, openSize, zoom, pane, setPane, nameFocusKey, dock, toggleDock, chooseFolder }}>
      <div className="screen">
        <TitleBar
          menus={[
            {
              name: 'File',
              items: [
                { text: goText, keys: keys('Ctrl+E'), off: !canExport, run: startExport },
                { text: 'Change folder', run: chooseFolder },
                { text: 'Back', run: goBack },
              ],
            },
            {
              name: 'View',
              items: [
                { text: `${showLeft ? 'Hide' : 'Show'} figures`, run: toggleLeft },
                { text: `${showRight ? 'Hide' : 'Show'} settings`, run: toggleRight },
                { text: `${dock ? 'Hide' : 'Show'} files`, run: toggleDock },
                { text: 'Fit in window', run: zoom.fitPage },
                { text: 'Real size', run: zoom.realSize },
              ],
            },
          ]}
        />
        <div className="body">
          {showLeft && (
            <FigureList
              onPickFigure={(id) => {
                choices.set({ openId: id })
                if (leftCovers) setLeft(false)
              }}
              onHide={toggleLeft}
            />
          )}
          <div className="project-work">
            <div className="action-bar">
              {!showLeft && <button className="tool" title="Show the figures" aria-label="Show the figures" onClick={toggleLeft}><Icon name="leftPanel" /></button>}
              <h1 className="export-title">Export</h1>
              <span className="project-space" />
              <button className="box big" onClick={goBack}>Cancel</button>
              <button className="main big" disabled={!canExport} onClick={startExport}>{goText}</button>
              <button className="tool" title="Show or hide the settings" aria-label="Show or hide the settings" aria-pressed={showRight} onClick={toggleRight}><Icon name="rightPanel" /></button>
            </div>
            <div className="body">
              <main className="project-main">
                <Preview picture={final.picture} busy={drawing} problem={final.problem} />
                {dock && <FileTable files={plan.files} statusText={statusText} look={look} />}
                <CheckBar checks={checks} good={drawing ? 'Drawing…' : exportGoodText(open?.figure ?? null)} />
              </main>
              {showRight && <ExportSettings />}
            </div>
          </div>
        </div>
        <footer className="status-bar">
          <span className={drawing ? 'project-state busy' : 'project-state'}>{drawing ? 'Working…' : 'Ready'}</span>
          <span>{statusText}</span>
          <span className="project-space" />
          <span>{paperSizeText(openSize.width, openSize.height)}</span>
          <ZoomStatus zoom={zoom} />
        </footer>
        {job && (
          <ExportDialog
            job={job}
            onClose={close}
            onStop={stop}
            onReplace={jobActions.replace}
            onKeepBoth={jobActions.keepBoth}
            onRetry={jobActions.retry}
            onUseProject={() => {
              choices.saveInProject()
              jobActions.retryInProject(`${project.name} › figures`)
            }}
            onOpenFolder={(id) => void attempt(() => askApp('showExportFolder', id))}
          />
        )}
      </div>
    </ExportContext>
  )
}
