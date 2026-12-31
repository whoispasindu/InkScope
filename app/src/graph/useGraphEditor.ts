import { useState } from 'react'
import { askEngine, type CurveStyle, type GraphChanges, type GraphSettings, type Table } from '../shared/engine.ts'
import { calculatedPart, type GraphEditor, type Pane } from './editor.ts'
import { useAnswer } from './useAnswer.ts'

interface Source {
  name: string
  table: Table
  settings: GraphSettings
  change: (changes: GraphChanges) => void
  firstPane?: Pane
}

/** Joins the settings of a graph with everything the engine says about them. */
export function useGraphEditor({ name, table, settings, change, firstPane = 'plot' }: Source): GraphEditor {
  const [curveKey, pickCurve] = useState('')
  const [pane, showPane] = useState<Pane>(firstPane)
  const version = `${table.id} ${table.version}`
  const calculated = `${version} ${calculatedPart(settings)}`

  const figure = useAnswer(calculated, async (signal) => ({
    calculated,
    settings,
    drawing: await askEngine('draw_graph', { graph: settings }, { signal }),
  }))
  const kinds = useAnswer(calculated, (signal) => askEngine('graph_kinds', { graph: settings }, { signal }))
  const suggestion = useAnswer(version, (signal) => askEngine('suggest_graph', { table: table.id }, { signal }))

  const drawing = figure.value?.drawing ?? null
  const styleOf = (key: string) => settings.styles[key] ?? drawing?.curves.find((curve) => curve.key === key)?.style
  return {
    name,
    table,
    settings,
    // While a new drawing is on its way, the old one is shown with the settings that belong to it.
    shown: figure.value && { drawing: figure.value.drawing, settings: figure.value.calculated === calculated ? settings : figure.value.settings },
    drawing,
    problem: figure.problem,
    busy: figure.busy,
    groups: suggestion.value?.groups ?? [],
    kinds: kinds.value ?? [],
    change,
    changeCurves: (keys: string[], part: Partial<CurveStyle>) =>
      change({ styles: Object.fromEntries(keys.map((key) => [key, { ...styleOf(key), ...part }])) }),
    curve: drawing?.curves.find((curve) => curve.key === curveKey) ?? drawing?.curves[0] ?? null,
    pickCurve,
    pane,
    showPane,
  }
}
