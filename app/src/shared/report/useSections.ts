import { useState } from 'react'

/** Which parts of a report are folded, and how to jump to one. */
export function useSections(foldedFirst: readonly string[] = []) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set(foldedFirst))
  return {
    /** The IDs of the folded parts */
    folded,
    setFolded: (ids: readonly string[]) => setFolded(new Set(ids)),
    fold: (id: string) => setFolded((now) => new Set(now.has(id) ? [...now].filter((other) => other !== id) : [...now, id])),
    /** Opens the part and moves it to the top of the page. */
    goTo: (id: string) => {
      setFolded((now) => new Set([...now].filter((other) => other !== id)))
      requestAnimationFrame(() => document.querySelector(`[data-section="${id}"]`)?.scrollIntoView({ block: 'start' }))
    },
  }
}

export type Sections = ReturnType<typeof useSections>
