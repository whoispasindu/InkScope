import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { Dialog } from '../shared/controls.tsx'
import { askApp, EngineProblem, type FoundCopy, type Project, type RecentProject } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { isCommand, keys } from '../shared/text.ts'
import { TitleBar, type Menu } from '../shared/TitleBar.tsx'
import { Examples, type ExampleId } from './Examples.tsx'
import { NewProjectDialog } from './NewProjectDialog.tsx'
import { OpenCopyDialog } from './OpenCopyDialog.tsx'
import { RecentProjects } from './RecentProjects.tsx'
import './start.css'

const RECOVER_SUFFIX = 'An older version of this project may still open.'

interface DamagedProject {
  id: string
  message: string
}

export function StartScreen() {
  const { setProject, show, chooseFiles, say, attempt } = useApp()
  const [recent, setRecent] = useState<RecentProject[] | null>(null)
  const [query, setQuery] = useState('')
  const [newOpen, setNewOpen] = useState(false)
  const [copy, setCopy] = useState<FoundCopy | null>(null)
  const [damaged, setDamaged] = useState<DamagedProject | null>(null)
  const [recovering, setRecovering] = useState(false)
  const [openingExample, setOpeningExample] = useState<ExampleId | null>(null)
  const mounted = useRef(true)
  const openingProject = useRef(false)

  const busy = openingExample !== null
  const dialogOpen = newOpen || copy !== null || damaged !== null

  useEffect(() => {
    mounted.current = true
    let cancelled = false
    void attempt(() => askApp('recentProjects')).then((list) => {
      if (!cancelled) setRecent(list ?? [])
    })
    return () => {
      cancelled = true
      mounted.current = false
    }
  }, [attempt])

  const enterProject = useCallback(
    (project: Project) => {
      setProject(project)
      show(project.tables.length ? 'worksheet' : 'import')
    },
    [setProject, show],
  )

  const openProjectFolder = useCallback(async () => {
    if (openingProject.current || busy) return
    openingProject.current = true
    try {
      const opened = await attempt(() => askApp('openProject'))
      if (mounted.current && opened) enterProject(opened)
    } finally {
      openingProject.current = false
    }
  }, [attempt, busy, enterProject])

  const chooseCopy = useCallback(async () => {
    const found = !busy && (await attempt(() => askApp('chooseLockedCopy')))
    if (mounted.current && found) setCopy(found)
  }, [attempt, busy])

  const openNew = useCallback(() => {
    if (!busy) setNewOpen(true)
  }, [busy])

  const importData = useCallback(() => {
    if (!busy) void chooseFiles()
  }, [busy, chooseFiles])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (dialogOpen || busy || !isCommand(event) || event.altKey || event.shiftKey) return
      const key = event.key.toLowerCase()
      if (key === 'i') { event.preventDefault(); importData() }
      else if (key === 'n') { event.preventDefault(); openNew() }
      else if (key === 'o') { event.preventDefault(); void openProjectFolder() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, dialogOpen, importData, openNew, openProjectFolder])

  const undoForget = useCallback(() => {
    void attempt(async () => {
      await askApp('bringBackProjects')
      const list = await askApp('recentProjects')
      if (mounted.current) setRecent(list)
    })
  }, [attempt])

  const clearRecent = () =>
    attempt(async () => {
      await askApp('forgetProject', null)
      if (!mounted.current) return
      setRecent([])
      setQuery('')
      say('The list is empty. Your project folders were not deleted.', { text: 'Undo', run: undoForget })
    })

  const forgetRecent = (project: RecentProject) =>
    attempt(async () => {
      await askApp('forgetProject', project.id)
      if (!mounted.current) return
      setRecent((list) => list?.filter((item) => item.id !== project.id) ?? [])
      say('Removed from this list. The folder was not deleted.', { text: 'Undo', run: undoForget })
    })

  const openRecent = async (project: RecentProject) => {
    if (!project.found) {
      say('This folder cannot be found. Connect the drive, or choose Find folder.')
      return
    }
    if (openingProject.current || busy) return
    openingProject.current = true
    try {
      const opened = await askApp('openRecent', project.id)
      if (mounted.current) enterProject(opened)
    } catch (error) {
      if (!mounted.current) return
      if (error instanceof EngineProblem && error.cancelled) return
      const message = error instanceof Error ? error.message : String(error)
      if (message.endsWith(RECOVER_SUFFIX)) setDamaged({ id: project.id, message })
      else say(message)
    } finally {
      openingProject.current = false
    }
  }

  const findRecent = async (project: RecentProject) => {
    if (openingProject.current || busy) return
    openingProject.current = true
    try {
      const opened = await attempt(() => askApp('findProject', project.id))
      if (mounted.current && opened) enterProject(opened)
    } finally {
      openingProject.current = false
    }
  }

  const recoverProject = async () => {
    if (!damaged || recovering) return
    setRecovering(true)
    try {
      const opened = await attempt(() => askApp('openRecent', damaged.id, true))
      if (!mounted.current) return
      setDamaged(null)
      if (opened) enterProject(opened)
    } finally {
      if (mounted.current) setRecovering(false)
    }
  }

  const openExample = async (id: ExampleId) => {
    if (busy || openingProject.current) return
    setOpeningExample(id)
    try {
      const opened = await attempt(() => askApp('openExample', id))
      if (!mounted.current || !opened) return
      setProject(opened)
      show('worksheet')
    } finally {
      if (mounted.current) setOpeningExample(null)
    }
  }

  const menus = useMemo<Menu[]>(
    () => [
      {
        name: 'File',
        items: [
          { text: 'Import data', keys: keys('Ctrl+I'), off: busy, run: importData },
          { text: 'New project', keys: keys('Ctrl+N'), off: busy, run: openNew },
          { text: 'Open project', keys: keys('Ctrl+O'), off: busy, run: () => void openProjectFolder() },
          { text: 'Open a locked copy', off: busy, run: () => void chooseCopy() },
        ],
      },
    ],
    [busy, chooseCopy, importData, openNew, openProjectFolder],
  )

  return (
    <div className="screen">
      <TitleBar menus={menus} />
      <div className="body">
        <nav aria-label="Start" className="start-nav">
          <div className="sidebar-head"><h2>Start</h2></div>
          <div className="start-actions">
            <button type="button" className="main start-action" disabled={busy} onClick={importData}><Icon name="import" />Import data</button>
            <button type="button" className="box start-action" disabled={busy} onClick={openNew}><Icon name="plus" />New project</button>
            <button type="button" className="box start-action" disabled={busy} onClick={() => void openProjectFolder()}><Icon name="folder" />Open project</button>
            <button type="button" className="box start-action" disabled={busy} onClick={() => void chooseCopy()}><Icon name="lock" />Open a locked copy</button>
            <p className="start-note">CSV, text and Excel files. You can also drop files anywhere in this window.</p>
          </div>
          <span className="start-spacer" />
          <div className="start-privacy">
            <strong><Icon name="lock" size={16} />Your data stays on this computer</strong>
            No account and no usage tracking. InkScope asks before it uses the internet.
          </div>
        </nav>

        <main className="start-main">
          {/* Wait for the list, so the examples do not jump away under the mouse. */}
          {recent && (
            <div className="start-inner">
              <RecentProjects
                projects={recent}
                query={query}
                busy={busy}
                onQueryChange={setQuery}
                onClear={() => void clearRecent()}
                onOpen={(project) => void openRecent(project)}
                onFind={(project) => void findRecent(project)}
                onForget={(project) => void forgetRecent(project)}
                onImport={importData}
              />
              <Examples openingId={openingExample} busy={busy} onOpen={(id) => void openExample(id)} />
            </div>
          )}
        </main>
      </div>

      {newOpen && <NewProjectDialog onClose={() => setNewOpen(false)} />}

      {copy && (
        <OpenCopyDialog
          key={`${copy.id} ${copy.changed}`}
          found={copy}
          onOther={() => void chooseCopy()}
          onOpened={(project) => {
            enterProject(project)
            say('The project is open. It is a normal folder now.')
          }}
          onClose={() => setCopy(null)}
        />
      )}

      {damaged && (
        <Dialog title="This project is damaged" width={440} onClose={recovering ? undefined : () => setDamaged(null)}>
          <p className="hint">{damaged.message}</p>
          <div className="foot">
            <button type="button" className="box" disabled={recovering} onClick={() => setDamaged(null)}>Cancel</button>
            <button type="button" className="main" disabled={recovering} onClick={() => void recoverProject()}>Open the older version</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
