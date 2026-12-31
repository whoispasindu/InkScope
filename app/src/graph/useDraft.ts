import { useState } from 'react'
import type { GraphChanges, GraphSettings } from '../shared/engine.ts'
import { mergeChanges } from '../shared/graph/editor.ts'

const MOST_STEPS = 100

interface Draft {
  settings: GraphSettings
  name: string
}

/** A graph that is not in the project yet, with its own undo. */
export function useDraft(first: Draft) {
  const [{ now, past, future }, setState] = useState<{ now: Draft; past: Draft[]; future: Draft[] }>({ now: first, past: [], future: [] })
  const step = (next: (now: Draft) => Draft) => setState((all) => ({ now: next(all.now), past: [...all.past, all.now].slice(-MOST_STEPS), future: [] }))
  return {
    ...now,
    change: (changes: GraphChanges) => step((draft) => ({ ...draft, settings: mergeChanges(draft.settings, changes) })),
    rename: (name: string) => step((draft) => ({ ...draft, name })),
    history: {
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      undo: () => setState((all) => (all.past.length ? { now: all.past.at(-1)!, past: all.past.slice(0, -1), future: [all.now, ...all.future] } : all)),
      redo: () => setState((all) => (all.future.length ? { now: all.future[0], past: [...all.past, all.now], future: all.future.slice(1) } : all)),
    },
  }
}
