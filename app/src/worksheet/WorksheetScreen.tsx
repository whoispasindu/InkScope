import { useEffect, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { MenuButton, type MenuItem } from '../shared/controls.tsx'
import { askApp, askEngine, type Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { isCommand, keys } from '../shared/text.ts'
import { TitleBar, type Menu } from '../shared/TitleBar.tsx'
import { useSidePanels } from '../shared/useSidePanels.ts'
import { CellStore } from './cellStore.ts'
import { ColumnPanel } from './ColumnPanel.tsx'
import { FormulaBar } from './FormulaBar.tsx'
import { Grid } from './Grid.tsx'
import { ShortcutList, ShortGuide } from './HelpDialogs.tsx'
import { ProjectList } from './ProjectList.tsx'
import { SearchDialog } from './SearchDialog.tsx'
import { SheetContext } from './sheet.ts'
import { newColumnItems, sortItems } from './sheetMenus.ts'
import { SheetTabs } from './SheetTabs.tsx'
import { SheetToolbar, type OpenForm } from './SheetToolbar.tsx'
import { StatusBar } from './StatusBar.tsx'
import { useCellActions } from './useCellActions.ts'
import { useSheetState } from './useSheetState.ts'
import './worksheet.css'

/** The page where data is prepared. */
export function WorksheetScreen({ project }: { project: Project }) {
  return project.tables.length ? <OpenSheets project={project} /> : <NoSheets project={project} />
}

function NoSheets({ project }: { project: Project }) {
  const { chooseFiles, show, setProject, attempt } = useApp()
  const undo = async () => {
    const answer = await attempt(() => askEngine('undo', {}))
    if (answer) setProject(answer.project)
  }
  return (
    <div className="screen">
      <TitleBar menus={[{ name: 'File', items: [{ text: 'Import data', run: () => void chooseFiles() }, { text: 'Open another project', run: () => show('start') }] }]} />
      <div className="sheet-empty">
        <h1>{project.name}</h1>
        <p>This project has no data yet.</p>
        <button className="main big" onClick={() => void chooseFiles()}><Icon name="import" />Import data</button>
        {project.can_undo && <button onClick={() => void undo()}>Undo</button>}
      </div>
    </div>
  )
}

type OpenDialog = 'search' | 'guide' | 'shortcuts' | null

function OpenSheets({ project }: { project: Project }) {
  const { chooseFiles, show, say, attempt } = useApp()
  const sheet = useSheetState(project)
  const actions = useCellActions(sheet)
  const [store] = useState(() => new CellStore(say))
  const [labels, setLabels] = useState(true)
  const [form, setForm] = useState<OpenForm>(null)
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const { showLeft, showRight, leftCovers, setLeft, toggleLeft, toggleRight } = useSidePanels()

  const importData = { text: 'Import data', keys: keys('Ctrl+I'), run: () => void chooseFiles() }
  const otherProject = { text: 'Open another project', keys: keys('Ctrl+O'), run: () => show('start') }
  const showFolder = { text: 'Show the project folder', run: () => void attempt(() => askApp('showProjectFolder')) }
  const undo = { text: 'Undo', keys: keys('Ctrl+Z'), off: !project.can_undo, run: () => void sheet.undo() }
  const redo = { text: 'Redo', keys: keys('Ctrl+Y'), off: !project.can_redo, run: () => void sheet.redo() }
  const search = { text: 'Search this project', keys: keys('Ctrl+K'), run: () => setDialog('search') }
  const paste = () => {
    document.querySelector<HTMLElement>('.sheet-grid')?.focus()
    void askApp('pasteHere')
  }
  const menus: Menu[] = [
    { name: 'File', items: [importData, otherProject, showFolder] },
    {
      name: 'Edit',
      items: [
        undo,
        redo,
        { text: 'Cut', keys: keys('Ctrl+X'), run: () => void actions.cut() },
        { text: 'Copy', keys: keys('Ctrl+C'), run: () => void actions.copy() },
        { text: 'Paste', keys: keys('Ctrl+V'), run: paste },
        { text: 'Fill down', keys: keys('Ctrl+D'), run: () => void actions.fillDown() },
        { text: 'Clear cells', keys: 'Delete', run: () => void actions.clear() },
        search,
      ],
    },
    {
      name: 'View',
      items: [
        { text: `${showLeft ? 'Hide' : 'Show'} project list`, run: toggleLeft },
        { text: `${showRight ? 'Hide' : 'Show'} column properties`, run: toggleRight },
        { text: `${labels ? 'Hide' : 'Show'} comment and formula rows`, run: () => setLabels(!labels) },
      ],
    },
    {
      name: 'Worksheet',
      items: [
        ...sortItems(sheet),
        { text: 'Filter', run: () => setForm('filter') },
        { text: 'Show all rows', off: !sheet.table.view, run: () => void sheet.setView(null, null) },
        { text: 'Add a formula column', run: () => setForm('formula') },
        ...newColumnItems(sheet),
      ],
    },
    {
      name: 'Help',
      items: [
        { text: 'Short guide', run: () => setDialog('guide') },
        { text: 'Keyboard shortcuts', run: () => setDialog('shortcuts') },
      ],
    },
  ]

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (dialog || !isCommand(event) || event.altKey) return
      const typing = (event.target as HTMLElement).matches('input, select')
      const letter = event.key.toLowerCase()
      const isRedo = letter === 'y' || (letter === 'z' && event.shiftKey)
      const item: MenuItem | undefined = isRedo ? redo : { k: search, i: importData, o: otherProject, z: undo }[letter]
      if (!item || (typing && (item === undo || item === redo))) return // Undo inside a field belongs to the field.
      event.preventDefault()
      if (!item.off) item.run()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const afterPick = () => leftCovers && setLeft(false)
  return (
    <SheetContext value={sheet}>
      <div className="screen">
        <TitleBar menus={menus} />
        <div className="body">
          {showLeft && <ProjectList onHide={toggleLeft} onImport={importData.run} onPick={afterPick} />}
          <div className="sheet-work">
            <div className="action-bar">
              {!showLeft && <button className="tool" title="Show project list" aria-label="Show project list" onClick={toggleLeft}><Icon name="leftPanel" /></button>}
              <MenuButton className="sheet-project" items={[otherProject, showFolder]}>
                <span className="cut">{project.name}</span>
                <Icon name="down" size={16} />
              </MenuButton>
              <span className="sheet-space" />
              <button className="tool" title={`Search this project (${search.keys})`} aria-label="Search this project" onClick={search.run}><Icon name="search" /></button>
              <button className="tool" title={`Undo (${undo.keys})`} aria-label="Undo" disabled={undo.off} onClick={undo.run}><Icon name="undo" /></button>
              <button className="tool" title={`Redo (${redo.keys})`} aria-label="Redo" disabled={redo.off} onClick={redo.run}><Icon name="redo" /></button>
              <span className="sheet-line" />
              <button className="box big" onClick={importData.run}><Icon name="import" />Import data</button>
              <button className="tool" title="Show or hide column properties" aria-label="Show or hide column properties" aria-pressed={showRight} onClick={toggleRight}><Icon name="rightPanel" /></button>
            </div>
            <div className="body">
              <main className="sheet-main">
                <SheetToolbar sheet={sheet} labels={labels} onLabels={() => setLabels(!labels)} form={form} onForm={setForm} />
                <FormulaBar sheet={sheet} store={store} />
                <Grid key={sheet.table.id} sheet={sheet} store={store} actions={actions} labels={labels} />
                <SheetTabs />
              </main>
              {showRight && <ColumnPanel />}
            </div>
          </div>
        </div>
        <StatusBar sheet={sheet} />
        {dialog === 'search' && <SearchDialog commands={menus.flatMap((menu) => menu.items).filter((item) => item !== search)} onClose={() => setDialog(null)} />}
        {dialog === 'guide' && <ShortGuide onClose={() => setDialog(null)} />}
        {dialog === 'shortcuts' && <ShortcutList onClose={() => setDialog(null)} />}
      </div>
    </SheetContext>
  )
}
