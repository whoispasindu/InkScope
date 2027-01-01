import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Project } from '../engine.ts'
import { useAnswer } from '../useAnswer.ts'
import { askPaper, type Paper } from './paperEngine.ts'

/** The linked paper of the project, compared again after each change of the data, and when the user comes back from another program. */
export function usePaper(project: Project | null) {
  const [turn, setTurn] = useState(0)
  const readPaper = useCallback(() => setTurn((now) => now + 1), [])
  const linked = project?.paper.linked ?? false
  useEffect(() => {
    if (!linked) return
    window.addEventListener('focus', readPaper)
    return () => window.removeEventListener('focus', readPaper)
  }, [linked, readPaper])

  const key = useMemo(
    () => (project?.paper.linked ? JSON.stringify([project.id, turn, project.paper, project.tables.map((table) => [table.id, table.name, table.version]), project.analyses, project.graphs, project.figures]) : ''),
    [project, turn],
  )
  const { value, problem, busy } = useAnswer(key, async (signal) => {
    if (!key) return null
    const paper = await askPaper('paper', {}, signal)
    return paper.source ? { project: project!.id, paper, read: new Date() } : null
  })
  const mine = value && linked && value.project === project?.id ? value : null
  return {
    /** Null until it was read for the first time, and without a paper */
    paper: mine ? (mine.paper as Paper) : null,
    paperRead: mine?.read ?? null,
    paperProblem: linked ? problem : '',
    paperBusy: linked && busy,
    readPaper,
  }
}
