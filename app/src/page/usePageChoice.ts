import { useState } from 'react'

/** The four tabs of the settings */
export type PageTab = 'page' | 'panel' | 'plot' | 'axes'
/** Select, or move the page with the mouse */
export type PageTool = 'pointer' | 'pan'

/** What is chosen on the page now. None of it is saved. `count` is the number of panels in the layout. */
export function usePageChoice(count: number) {
  const [chosen, setPlace] = useState(0)
  const [tab, setTab] = useState<PageTab>('page')
  const [tool, setTool] = useState<PageTool>('pointer')
  const [curveKey, setCurveKey] = useState('')
  const [addingAt, setAddingAt] = useState<number | null>(null)
  /** An undo can bring back a smaller layout. */
  const place = Math.min(chosen, count - 1)
  return {
    /** The chosen panel, from 0 */
    place,
    setPlace,
    tab,
    setTab,
    tool,
    setTool,
    /** The chosen curve in the chosen panel. Empty for the first one */
    curveKey,
    setCurveKey,
    /** The panel whose list of graphs is open */
    addingAt,
    setAddingAt,
    selectPanel: (next: number, nextTab: PageTab, curve = next === place ? curveKey : '') => {
      setPlace(next)
      setTab(nextTab)
      setCurveKey(curve)
    },
  }
}

export type PageChoice = ReturnType<typeof usePageChoice>
