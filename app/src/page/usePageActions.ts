import { useApp } from '../shared/app.ts'
import type { DrawnFigure, FigureChanges, FigureSettings, PanelChanges, SavedFigure } from '../shared/engine.ts'
import { PANELS } from '../shared/newFigure.ts'
import { many } from '../shared/text.ts'
import type { LayoutId } from './layouts.ts'
import type { PageChoice } from './usePageChoice.ts'

type PagePanel = FigureSettings['panels'][number]

const EMPTY: PagePanel = { graph: '', changes: {} }

/** Every change that the user can make to a page. Each one is a single step for undo. */
export function usePageActions(figure: SavedFigure, drawn: DrawnFigure | null, { place, setPlace, setTab, setCurveKey, setAddingAt }: PageChoice) {
  const { change, say } = useApp()
  const count = PANELS[figure.layout]

  const changeFigure = (changes: FigureChanges) => void change('change_figure', { figure: figure.id, changes })
  const changePanel = (target: number, changes: PanelChanges | null) => void change('change_panel', { figure: figure.id, place: target, changes })
  const setPanels = (next: (panel: PagePanel, index: number) => PagePanel) => {
    changeFigure({ panels: figure.panels.map(next) })
    setAddingAt(null)
  }

  /** Switches the legend or the grid lines of several panels in one step. */
  const switchInPanels = (places: number[], changes: Pick<PanelChanges, 'legend' | 'grid'>) =>
    setPanels((panel, index) => (places.includes(index) ? { ...panel, changes: { ...panel.changes, ...changes } } : panel))

  return {
    changeFigure,
    changePanel,
    switchInPanels,

    chooseLayout: (layout: LayoutId) => {
      if (layout === figure.layout) return
      const next = PANELS[layout]
      const lost = figure.panels.slice(next, count).filter((panel) => panel.graph).length
      changeFigure({ layout })
      setAddingAt(null)
      if (place >= next) setPlace(next - 1)
      if (lost) say(`${many(lost, 'graph')} ${lost === 1 ? 'does' : 'do'} not fit this layout. ${lost === 1 ? 'It comes' : 'They come'} back if you choose a larger one.`)
    },

    setPanelGraph: (target: number, graph: string) => {
      setPanels((panel, index) => (index === target ? { graph, changes: {} } : panel))
      setPlace(target)
      setTab('panel')
      setCurveKey('')
    },

    swapPanels: (from: number, to: number) => {
      setPanels((panel, index) => (index === from ? figure.panels[to] : index === to ? figure.panels[from] : panel))
      setPlace(to)
      setTab((now) => (now === 'page' ? 'panel' : now))
      say('Panels swapped. The letters follow their place.')
    },

    clearPanel: (target: number) => {
      setPanels((panel, index) => (index === target ? EMPTY : panel))
      setCurveKey('')
      say('Taken off this page. The graph is still in your project.')
    },

    resetPanel: (target: number) => {
      changePanel(target, null)
      say('This panel looks like the original graph again.')
    },

    toggleAllGrid: () => {
      const filled = figure.panels.slice(0, count).flatMap((panel, index) => (panel.graph ? [index] : []))
      if (!filled.length) return say('Add a graph first.')
      switchInPanels(filled, { grid: !filled.every((index) => drawn?.panels[index]?.settings?.grid) })
    },

    toggleShareX: () => {
      if (!figure.share_x && drawn && !drawn.can_share_x) return say('Nothing to share yet. It needs two graphs with numbers on X, one above the other.')
      changeFigure({ share_x: !figure.share_x })
    },
  }
}

export type PageActions = ReturnType<typeof usePageActions>
