import { useLayoutEffect, useState, type ReactNode } from 'react'
import { useApp } from '../app.ts'
import { MenuButton, type MenuItem } from '../controls.tsx'
import { askApp, type Project } from '../engine.ts'
import { Icon } from '../Icon.tsx'
import { MakeCopyDialog } from '../locked/MakeCopyDialog.tsx'
import { isCommand, keys } from '../text.ts'
import { TitleBar, type Menu } from '../TitleBar.tsx'
import { useSidePanels } from '../useSidePanels.ts'
import { About } from './About.tsx'
import { ShortcutList, ShortGuide } from './HelpDialogs.tsx'
import { ProjectTree } from './ProjectTree.tsx'
import { SearchDialog } from './SearchDialog.tsx'
import './project.css'

interface ProjectFrameProps {
  project: Project
  /** The IDs of the open sheet, graph and page, for the project list */
  sheet?: string
  graph?: string
  figure?: string
  /** The ID of the open analysis */
  analysis?: string
  /** The open text file of the paper, and the one with a mistake */
  text?: string
  wrongText?: string
  onSheet: (id: string) => void
  /** Menu items of this page. They come after the ones that every page has. */
  file?: MenuItem[]
  edit?: MenuItem[]
  view?: MenuItem[]
  menus: Menu[]
  /** Below the sheets and graphs in the project list. `done` closes the list if it covers the page. */
  side?: (done: () => void) => ReactNode
  /** A page with a left bar of its own, in the place of the project list */
  left?: { name: string; bar: (bar: { hide: () => void; done: () => void }) => ReactNode }
  panelName: string
  panel: ReactNode
  status: ReactNode
  /** What the page itself is doing now, and a file that is not saved */
  busy?: string
  unsaved?: string
  /** A main button at the end of the top bar */
  action?: ReactNode
  /** Undo and redo of the page itself, for changes that are not in the project yet */
  history?: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean }
  children: ReactNode
}

type OpenDialog = 'search' | 'guide' | 'shortcuts' | 'about' | 'copy' | null

/** Everything around a page of a project: menus, project list, tabs, undo, side panel and the line at the bottom. */
export function ProjectFrame({ project, sheet, graph, figure, analysis, text, wrongText, onSheet, file = [], edit = [], view = [], menus, side, left, panelName, panel, status, busy, unsaved, action, history, children }: ProjectFrameProps) {
  const { chooseFiles, show, attempt, undo, redo, waiting, saveFailed, exportFigure, screen, paper, paperView, showPaper } = useApp()
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const { showLeft, showRight, leftCovers, setLeft, toggleLeft, toggleRight } = useSidePanels()

  const leftName = left?.name ?? 'project list'
  const importData = { text: 'Import data', keys: keys('Ctrl+I'), run: () => void chooseFiles() }
  const otherProject = { text: 'Open another project', keys: keys('Ctrl+O'), run: () => show('start') }
  const showFolder = { text: 'Show the project folder', run: () => void attempt(() => askApp('showProjectFolder')) }
  const lockedCopy = { text: 'Make a locked copy…', run: () => setDialog('copy') }
  const back = { text: 'Undo', keys: keys('Ctrl+Z'), off: !(history ? history.canUndo : project.can_undo), run: history?.undo ?? (() => void undo()) }
  const again = { text: 'Redo', keys: keys('Ctrl+Y'), off: !(history ? history.canRedo : project.can_redo), run: history?.redo ?? (() => void redo()) }
  const toExport = graph ?? figure
  const exportIt = toExport ? [{ text: 'Export', keys: keys('Ctrl+E'), run: () => exportFigure(toExport) }] : []
  const search = { text: 'Search this project', keys: keys('Ctrl+K'), run: () => setDialog('search') }
  const allMenus: Menu[] = [
    { name: 'File', items: [importData, ...exportIt, ...file, lockedCopy, otherProject, showFolder] },
    { name: 'Edit', items: [back, again, ...edit, search] },
    {
      name: 'View',
      items: [
        { text: `${showLeft ? 'Hide' : 'Show'} ${leftName}`, run: toggleLeft },
        { text: `${showRight ? 'Hide' : 'Show'} ${panelName}`, off: !panel, run: toggleRight },
        ...view,
      ],
    },
    ...menus,
    {
      name: 'Help',
      items: [
        { text: 'Short guide', run: () => setDialog('guide') },
        { text: 'Keyboard shortcuts', run: () => setDialog('shortcuts') },
        { text: 'About InkScope', run: () => setDialog('about') },
      ],
    },
  ]

  // With the screen, not after it: a fast Ctrl+Y after an undo must already be allowed.
  useLayoutEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || dialog || !isCommand(event) || event.altKey) return
      const typing = (event.target as HTMLElement).closest('input:not([data-saved]), textarea, .cm-editor') !== null
      const letter = event.key.toLowerCase()
      const isRedo = letter === 'y' || (letter === 'z' && event.shiftKey)
      const item: MenuItem | undefined = isRedo ? again : { k: search, i: importData, o: otherProject, e: exportIt[0], z: back }[letter]
      if (!item || (typing && (item === back || item === again))) return // While typing, undo belongs to the field.
      event.preventDefault()
      if (!item.off) item.run()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const afterPick = () => leftCovers && setLeft(false)
  return (
    <div className="screen">
      <TitleBar menus={allMenus} />
      <div className="body">
        {showLeft && left && left.bar({ hide: toggleLeft, done: afterPick })}
        {showLeft && !left && (
          <nav className="sidebar" aria-label="Project">
            <div className="sidebar-head">
              <h2>Project Explorer</h2>
              <button className="tool" title="Import data" aria-label="Import data into this project" onClick={importData.run}><Icon name="plus" /></button>
              <button className="tool" title="Hide project list" aria-label="Hide project list" onClick={toggleLeft}><Icon name="leftPanel" /></button>
            </div>
            <ProjectTree project={project} sheet={sheet} graph={graph} figure={figure} analysis={analysis} text={text} wrongText={wrongText} onSheet={onSheet} onPick={afterPick} />
            {side?.(afterPick)}
          </nav>
        )}
        <div className="project-work">
          <div className="action-bar">
            {!showLeft && <button className="tool" title={`Show ${leftName}`} aria-label={`Show ${leftName}`} onClick={toggleLeft}><Icon name="leftPanel" /></button>}
            <MenuButton className="project-name" items={[lockedCopy, showFolder, otherProject]}>
              <span className="cut">{project.name}</span>
              <Icon name="down" size={16} />
            </MenuButton>
            <span className="project-space" />
            <button className="tool" title={`Search this project (${search.keys})`} aria-label="Search this project" onClick={search.run}><Icon name="search" /></button>
            <button className="tool" title={`Undo (${back.keys})`} aria-label="Undo" disabled={back.off} onClick={back.run}><Icon name="undo" /></button>
            <button className="tool" title={`Redo (${again.keys})`} aria-label="Redo" disabled={again.off} onClick={again.run}><Icon name="redo" /></button>
            <span className="project-line" />
            {action ?? <button className="box big" onClick={importData.run}><Icon name="import" />Import data</button>}
            {paper && paper.review.causes.length > 0 && !(screen === 'manuscript' && paperView === 'review') && (
              <button className={screen === 'manuscript' ? 'box big review-button' : 'box big'} onClick={() => showPaper('review')}><Icon name="manuscript" />Review changes</button>
            )}
            {exportIt.map((item) => <button key="export" className="main big" title={`Export (${item.keys})`} onClick={item.run}><Icon name="export" />Export</button>)}
            <button className="tool" title={panel ? `Show or hide ${panelName}` : `This view has no ${panelName}`} aria-label={`Show or hide ${panelName}`} aria-pressed={Boolean(panel) && showRight} disabled={!panel} onClick={toggleRight}><Icon name="rightPanel" /></button>
          </div>
          <div className="body">
            <main className="project-main">
              <PageTabs project={project} />
              {children}
            </main>
            {showRight && panel}
          </div>
        </div>
      </div>
      <footer className="status-bar">
        <span className={waiting || busy ? 'project-state busy' : 'project-state'}>{waiting ? 'Working…' : busy || 'Ready'}</span>
        {status}
        <span className={saveFailed || unsaved ? 'project-saved failed' : 'project-saved'}>
          <Icon name={saveFailed || unsaved ? 'warn' : 'okay'} size={14} />
          {saveFailed ? 'Not saved' : unsaved ? `${unsaved} is not saved yet` : project.saved ? 'Saved on this computer' : 'Saving…'}
        </span>
      </footer>
      {dialog === 'search' && <SearchDialog project={project} commands={allMenus.flatMap((menu) => menu.items).filter((item) => item !== search)} onClose={() => setDialog(null)} />}
      {dialog === 'guide' && <ShortGuide onClose={() => setDialog(null)} />}
      {dialog === 'shortcuts' && <ShortcutList onClose={() => setDialog(null)} />}
      {dialog === 'copy' && <MakeCopyDialog onClose={() => setDialog(null)} />}
      {dialog === 'about' && <About onClose={() => setDialog(null)} />}
    </div>
  )
}

/** The pages of a project */
function PageTabs({ project }: { project: Project }) {
  const { screen, show, openSheet, makeGraph } = useApp()
  const onSheet = screen === 'worksheet'
  const onAnalysis = screen === 'analysis'
  const onManuscript = screen === 'manuscript'
  const onLibrary = screen === 'library'
  const onGraph = !onSheet && !onAnalysis && !onManuscript && !onLibrary
  const openGraphs = () => (project.graphs.length ? show('graph') : makeGraph({ table: openSheet ?? project.tables[0].id }))
  return (
    <div className="page-tabs">
      <button aria-current={onSheet ? 'page' : undefined} onClick={() => show('worksheet')}><Icon name="table" />Worksheet</button>
      <button aria-current={onGraph ? 'page' : undefined} onClick={() => !onGraph && openGraphs()}><Icon name="graph" />Graph</button>
      <button aria-current={onAnalysis ? 'page' : undefined} onClick={() => show('analysis')}><Icon name="analysis" />Analysis</button>
      <button aria-current={onManuscript ? 'page' : undefined} onClick={() => show('manuscript')}><Icon name="manuscript" />Manuscript</button>
      <button aria-current={onLibrary ? 'page' : undefined} onClick={() => show('library')}><Icon name="library" />Library</button>
    </div>
  )
}
