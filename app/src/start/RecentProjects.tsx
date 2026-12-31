import { Icon } from '../shared/Icon.tsx'
import type { RecentProject } from '../shared/engine.ts'
import { day, many } from '../shared/text.ts'

interface RecentProjectsProps {
  projects: RecentProject[] | null
  query: string
  busy: boolean
  onQueryChange: (value: string) => void
  onClear: () => void
  onOpen: (project: RecentProject) => void
  onFind: (project: RecentProject) => void
  onForget: (project: RecentProject) => void
  onImport: () => void
}

export function RecentProjects({
  projects,
  query,
  busy,
  onQueryChange,
  onClear,
  onOpen,
  onFind,
  onForget,
  onImport,
}: RecentProjectsProps) {
  const hasAny = (projects?.length ?? 0) > 0
  const needle = query.trim().toLowerCase()
  const visible =
    projects?.filter((project) => !needle || project.name.toLowerCase().includes(needle) || project.folder.toLowerCase().includes(needle)) ?? []

  return (
    <>
      <div className="start-recent-head">
        <h1>Recent projects</h1>
        {hasAny && (
          <>
            <input
              aria-label="Search recent projects"
              placeholder="Search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              className="start-search"
            />
            <button type="button" disabled={busy} onClick={onClear}>
              Clear list
            </button>
          </>
        )}
      </div>

      {projects !== null && hasAny && (
        <div className="start-list">
          {visible.map((project) => (
            <div key={project.id} className="start-row">
              <button type="button" className="start-open" disabled={busy} onClick={() => onOpen(project)}>
                <span className={project.found ? 'start-row-icon' : 'start-row-icon start-row-lost'} aria-hidden="true">
                  <Icon name="folder" size={20} />
                </span>
                <span className="start-row-info">
                  <span className="start-row-name cut" title={project.name}>
                    {project.name}
                  </span>
                  <span className="start-row-path" title={project.folder}>
                    {project.folder}
                  </span>
                  {!project.found && <span className="start-row-missing">Folder not found. Is the drive connected?</span>}
                </span>
                <span className="start-row-meta">
                  <span>{day(project.opened)}</span>
                  <span>{many(project.tables, 'table')}</span>
                </span>
              </button>
              {!project.found && (
                <button type="button" className="box" disabled={busy} onClick={() => onFind(project)}>
                  Find folder
                </button>
              )}
              <button
                type="button"
                className="tool"
                disabled={busy}
                onClick={() => onForget(project)}
                title="Remove from this list"
                aria-label={`Remove ${project.name} from this list`}
              >
                <Icon name="close" size={15} />
              </button>
            </div>
          ))}
          {visible.length === 0 && <p className="start-no-match">No recent project matches “{query}”.</p>}
        </div>
      )}

      {projects !== null && !hasAny && (
        <div className="start-empty">
          <strong>No projects yet</strong>
          <p>Drop a data file here, or choose one. You can also try an example below first.</p>
          <button type="button" className="main start-empty-btn" disabled={busy} onClick={onImport}>
            <Icon name="import" />
            Import data
          </button>
        </div>
      )}
    </>
  )
}
