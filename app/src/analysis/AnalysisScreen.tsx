import { useApp } from '../shared/app.ts'
import type { Project } from '../shared/engine.ts'
import './analysis.css'
import { NoReports } from './NoReports.tsx'
import { ReportFrame } from './ReportFrame.tsx'

/** The page where results are calculated. Each analysis is one report. */
export function AnalysisScreen({ project }: { project: Project }) {
  const { openAnalysis } = useApp()
  const analysis = project.analyses.find((item) => item.id === openAnalysis) ?? project.analyses.at(-1)
  return analysis ? <ReportFrame key={analysis.id} project={project} analysis={analysis} /> : <NoReports project={project} />
}
