import { useState } from 'react'
import { useApp } from '../shared/app.ts'
import { ANALYSIS_KINDS } from '../shared/analysisKinds.ts'
import { Select } from '../shared/controls.tsx'
import type { AnalysisKind, Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { ProjectFrame } from '../shared/project/ProjectFrame.tsx'
import { useStartAnalysis } from '../shared/useStartAnalysis.ts'
import { useOpenSheet } from '../shared/sheet/useOpenSheet.ts'

/** The Analysis page of a project that has no report yet. */
export function NoReports({ project }: { project: Project }) {
  const { openSheet } = useApp()
  const startAnalysis = useStartAnalysis()
  const goToSheet = useOpenSheet()
  const [picked, setPicked] = useState(openSheet)
  const table = project.tables.find((item) => item.id === picked) ?? project.tables[0]
  const start = (kind: AnalysisKind) => void startAnalysis(kind, table)
  return (
    <ProjectFrame
      project={project}
      onSheet={(id) => goToSheet(project.tables.find((item) => item.id === id)!)}
      menus={[{ name: 'Analysis', items: ANALYSIS_KINDS.map(({ kind, name }) => ({ text: name, run: () => start(kind) })) }]}
      side={() => null}
      panelName="analysis settings"
      panel={null}
      status={<span className="project-space" />}
    >
      <div className="no-reports">
        <h2>What do you want to calculate?</h2>
        <label>
          From the sheet
          <Select value={table.id} options={project.tables.map((item) => [item.id, item.name] as const)} label="Sheet" onChange={setPicked} />
        </label>
        <div>
          {ANALYSIS_KINDS.map(({ kind, name, icon, use }) => (
            <button key={kind} onClick={() => start(kind)}>
              <Icon name={icon} size={24} color="var(--icon-purple)" />
              <strong>{name}</strong>
              <small>{use}</small>
            </button>
          ))}
        </div>
        <p>You get a report that you can change at any time. It calculates again when the data changes.</p>
      </div>
    </ProjectFrame>
  )
}
