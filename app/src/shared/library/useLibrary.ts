import { useCallback, useEffect, useState } from 'react'
import type { ScreenName } from '../app.ts'
import type { Project } from '../engine.ts'
import type { Writing } from '../manuscript/useWriting.ts'
import { useAnswer } from '../useAnswer.ts'
import { askLibrary } from './libraryEngine.ts'

/** The library of the project and where the paper cites it. It is read again after each change, when the Library tab opens, and when the user comes back from another program. */
export function useLibrary(project: Project | null, writing: Writing | null, screen: ScreenName, onProject: (project: Project) => void) {
  const [turn, setTurn] = useState(0)
  const readLibrary = useCallback(() => setTurn((now) => now + 1), [])
  useEffect(() => {
    window.addEventListener('focus', readLibrary)
    return () => window.removeEventListener('focus', readLibrary)
  }, [readLibrary])

  const key = project ? JSON.stringify([project.id, project.library.stamp, project.paper.linked, screen === 'library', turn]) : ''
  const { value, problem, busy } = useAnswer(key, async (signal) => {
    if (!project) return null
    await writing?.texts.save() // A place is a position in the saved text.
    const library = await askLibrary('library', {}, signal)
    // The library takes new entries of refs.bib by itself.
    if (!signal.aborted && library.stamp !== project.library.stamp) onProject(library.project)
    return library
  })
  return {
    /** Null until it was read for the first time */
    library: value && value.project.id === project?.id ? value : null,
    libraryProblem: problem,
    libraryBusy: busy,
    readLibrary,
  }
}
