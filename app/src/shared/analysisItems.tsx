import { ANALYSIS_KINDS } from './analysisKinds.ts'
import type { MenuItem } from './controls.tsx'
import type { AnalysisKind } from './engine.ts'
import { Icon } from './Icon.tsx'

/** A menu with every kind of analysis, its picture and one line about it. */
export const analysisItems = (run: (kind: AnalysisKind) => void): MenuItem[] =>
  ANALYSIS_KINDS.map(({ kind, name, icon, use }) => ({ text: name, more: use, before: <Icon name={icon} color="var(--icon-purple)" />, run: () => run(kind) }))
