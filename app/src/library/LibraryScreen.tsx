import type { Project } from '../shared/engine.ts'
import { ProjectFrame } from '../shared/project/ProjectFrame.tsx'
import { useOpenSheet } from '../shared/sheet/useOpenSheet.ts'

/** The references of the project: collections on the left, the list in the middle, the chosen item on the right */
export function LibraryScreen({ project }: { project: Project }) {
  const openSheet = useOpenSheet()
  return (
    <ProjectFrame project={project} onSheet={(id) => openSheet(project.tables.find((table) => table.id === id)!)} menus={[]} panelName="details" panel={null} status={null}>
      <p className="report-note">Library</p>
    </ProjectFrame>
  )
}
