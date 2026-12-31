import type { CurveStyle, DrawnFigure, GraphChanges, GraphSettings, PanelChanges, Project, SavedFigure } from '../shared/engine.ts'
import { looksToSend, type GraphEditor } from '../shared/graph/editor.ts'
import type { PageActions } from './usePageActions.ts'
import type { PageChoice } from './usePageChoice.ts'

const PANEL_KEYS = [
  'kind',
  'bins',
  'errors',
  'x_axis',
  'y_axis',
  'right_axis',
  'connect',
  'grid',
  'legend',
  'legend_at',
  'frame',
  'small_ticks',
  'ticks',
  'styles',
] as const

/** Keeps only the graph settings that a panel may change on its page. */
export function onlyPanelChanges(changes: GraphChanges): PanelChanges {
  const kept: PanelChanges = {}
  for (const key of PANEL_KEYS) {
    if (changes[key] !== undefined) Object.assign(kept, { [key]: changes[key] })
  }
  return kept
}

interface PanelEditorSource {
  project: Project
  figure: SavedFigure
  drawn: DrawnFigure | null
  busy: boolean
  choice: Pick<PageChoice, 'place' | 'tab' | 'setTab' | 'curveKey' | 'setCurveKey'>
  changePanel: PageActions['changePanel']
}

/** The settings of the chosen panel in the form that the graph screens use, or null if the panel is empty. */
export function usePanelEditor({ project, figure, drawn, busy, choice, changePanel }: PanelEditorSource): GraphEditor | null {
  const { place, tab, setTab, curveKey, setCurveKey } = choice
  const record = figure.panels[place]
  const drawnPanel = drawn?.panels[place]
  const graph = project.graphs.find((item) => item.id === record.graph)
  const table = project.tables.find((item) => item.id === graph?.table)
  if (!graph || !table) return null

  const { id: _, name, ...graphSettings } = graph
  const settings: GraphSettings = drawnPanel?.settings ?? graphSettings
  const drawing = drawnPanel?.drawing ?? null
  const saved = { ...graph.styles, ...record.changes.styles }
  const change = (changes: GraphChanges) => {
    const allowed = onlyPanelChanges(changes)
    if (Object.keys(allowed).length > 0) changePanel(place, allowed)
  }
  const changeLooks = (looks: Record<string, Partial<CurveStyle>>) => {
    changePanel(place, { styles: looksToSend(saved, drawing, looks) })
  }
  const changeCurves = (keys: string[], look: Partial<CurveStyle>) => {
    changeLooks(Object.fromEntries(keys.map((key) => [key, look])))
  }
  const curve = drawing?.curves.find((item) => item.key === curveKey) ?? drawing?.curves[0] ?? null
  return {
    name,
    table,
    settings,
    drawing,
    shown: drawing ? { settings, drawing } : null,
    problem: drawnPanel?.problem ?? '',
    busy,
    groups: [],
    kinds: [],
    change,
    changeLooks,
    changeCurves,
    curve,
    pickCurve: setCurveKey,
    pane: tab === 'panel' ? 'data' : tab,
    showPane: (pane) => setTab(pane === 'plot' || pane === 'axes' || pane === 'page' ? pane : 'panel'),
    onPage: figure.colors,
  }
}
