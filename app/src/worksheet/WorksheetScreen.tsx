import { useState } from 'react'
import { ANALYSIS_KINDS } from '../shared/analysisKinds.ts'
import { useApp } from '../shared/app.ts'
import type { Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { ProjectFrame } from '../shared/project/ProjectFrame.tsx'
import { cellItems } from '../shared/sheet/cellItems.ts'
import { CellStore } from '../shared/sheet/cellStore.ts'
import { Grid } from '../shared/sheet/Grid.tsx'
import { SheetContext } from '../shared/sheet/sheet.ts'
import { useCellActions } from '../shared/sheet/useCellActions.ts'
import { useSheetState } from '../shared/sheet/useSheetState.ts'
import { useStartAnalysis } from '../shared/useStartAnalysis.ts'
import { TitleBar } from '../shared/TitleBar.tsx'
import { ColumnList } from './ColumnList.tsx'
import { ColumnPanel } from './ColumnPanel.tsx'
import { FormulaBar } from './FormulaBar.tsx'
import { graphColumns, newColumnItems, sortItems } from './sheetMenus.ts'
import { SheetStatus } from './SheetStatus.tsx'
import { SheetTabs } from './SheetTabs.tsx'
import { SheetToolbar, type OpenForm } from './SheetToolbar.tsx'
import { useSaveSheet } from './useSaveSheet.ts'
import './worksheet.css'

/** The page where data is prepared. */
export function WorksheetScreen({ project }: { project: Project }) {
  return project.tables.length ? <OpenSheets project={project} /> : <NoSheets project={project} />
}

function NoSheets({ project }: { project: Project }) {
  const { chooseFiles, show, undo } = useApp()
  return (
    <div className="screen">
      <TitleBar menus={[{ name: 'File', items: [{ text: 'Import data', run: () => void chooseFiles() }, { text: 'Open another project', run: () => show('start') }] }]} />
      <div className="project-empty">
        <h1>{project.name}</h1>
        <p>This project has no data yet.</p>
        <button className="main big" onClick={() => void chooseFiles()}><Icon name="import" />Import data</button>
        {project.can_undo && <button onClick={() => void undo()}>Undo</button>}
      </div>
    </div>
  )
}

function OpenSheets({ project }: { project: Project }) {
  const { say } = useApp()
  const sheet = useSheetState(project)
  const actions = useCellActions(sheet)
  const save = useSaveSheet(sheet.table)
  const startAnalysis = useStartAnalysis()
  const [store] = useState(() => new CellStore(say))
  const [labels, setLabels] = useState(true)
  const [form, setForm] = useState<OpenForm>(null)
  return (
    <SheetContext value={sheet}>
      <ProjectFrame
        project={project}
        sheet={sheet.table.id}
        onSheet={(id) => sheet.openTable(id)}
        file={[{ text: 'Save this sheet as CSV', run: () => void save() }]}
        edit={cellItems(sheet, actions)}
        view={[{ text: `${labels ? 'Hide' : 'Show'} comment and formula rows`, run: () => setLabels(!labels) }]}
        menus={[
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
          { name: 'Analysis', items: ANALYSIS_KINDS.map(({ kind, name }) => ({ text: name, run: () => void startAnalysis(kind, sheet.table, graphColumns(sheet)) })) },
        ]}
        side={(done) => <ColumnList onPick={done} />}
        panelName="column properties"
        panel={<ColumnPanel />}
        status={<SheetStatus sheet={sheet} />}
      >
        <SheetToolbar sheet={sheet} labels={labels} onLabels={() => setLabels(!labels)} form={form} onForm={setForm} />
        <FormulaBar sheet={sheet} store={store} />
        <Grid key={sheet.table.id} sheet={sheet} store={store} actions={actions} labels={labels} />
        <SheetTabs />
      </ProjectFrame>
    </SheetContext>
  )
}
