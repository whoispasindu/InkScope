import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ImportScreen } from './import/ImportScreen.tsx'
import { AppContext, type AppState, type ScreenName } from './shared/app.ts'
import { askApp, EngineProblem, type ChosenFile, type Project } from './shared/engine.ts'
import { StartScreen } from './start/StartScreen.tsx'
import { WorksheetScreen } from './worksheet/WorksheetScreen.tsx'

interface Message {
  text: string
  action?: { text: string; run: () => void }
}

/** Keeps the open project, the current screen and the short message at the bottom. */
export default function App() {
  const [project, setProject] = useState<Project | null>(null)
  const [screen, show] = useState<ScreenName>('start')
  const [files, setFiles] = useState<ChosenFile[]>([])
  const [openSheet, setOpenSheet] = useState<string | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)
  const timer = useRef(0)

  const say = useCallback((text: string, action?: Message['action']) => {
    window.clearTimeout(timer.current)
    setMessage({ text, action })
    timer.current = window.setTimeout(() => setMessage(null), Math.max(action ? 7000 : 3800, text.length * 60))
  }, [])

  const attempt = useCallback(
    async <T,>(work: () => Promise<T>) => {
      try {
        return await work()
      } catch (error) {
        if (!(error instanceof EngineProblem && error.cancelled)) say(error instanceof Error ? error.message : String(error))
        return undefined
      }
    },
    [say],
  )

  /** New files join the ones that already wait. */
  const addFiles = useCallback((added: ChosenFile[] | undefined) => {
    if (!added?.length) return
    setFiles((now) => [...now, ...added.filter((file) => !now.some((other) => other.id === file.id))])
    show('import')
  }, [])
  const chooseFiles = useCallback(async () => addFiles(await attempt(() => askApp('chooseFiles'))), [addFiles, attempt])

  useEffect(() => {
    const over = (event: DragEvent) => event.preventDefault()
    const drop = (event: DragEvent) => {
      event.preventDefault()
      const dropped = [...(event.dataTransfer?.files ?? [])]
      if (dropped.length) void attempt(() => askApp('dropFiles', dropped)).then(addFiles)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [addFiles, attempt])

  useEffect(
    () =>
      window.inkscope.onEngineEvent((news) => {
        if (news.event === 'stopped') return say('The calculation engine stopped. Close InkScope and start it again. Your saved data is safe.')
        if (news.event === 'not_saved') say(`Your last changes are not saved yet. ${news.message}`)
        setSaveFailed(news.event === 'not_saved')
        setProject((now) => now && { ...now, saved: news.event === 'saved' })
      }),
    [say],
  )

  const state = useMemo<AppState>(() => ({ project, setProject, show, openSheet, setOpenSheet, saveFailed, files, setFiles, chooseFiles, say, attempt }), [project, openSheet, saveFailed, files, chooseFiles, say, attempt])
  return (
    <AppContext value={state}>
      {screen === 'start' && <StartScreen />}
      {screen === 'import' && <ImportScreen />}
      {screen === 'worksheet' && project && <WorksheetScreen key={project.id} project={project} />}
      <div className="toast" role="status">
        {message && (
          <div>
            {message.text}
            {message.action && (
              <button
                onClick={() => {
                  setMessage(null)
                  message.action?.run()
                }}
              >
                {message.action.text}
              </button>
            )}
          </div>
        )}
      </div>
    </AppContext>
  )
}
