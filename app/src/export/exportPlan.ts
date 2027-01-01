import type { FigureExport } from '../shared/engine.ts'
import type { CheckedFigure } from './exportChecks.ts'
import { fileNameError } from './fileNames.ts'
import { filesToMake, selectedFileKinds } from './filesToMake.ts'
import type { ExportChoices } from './useExportChoices.ts'
import type { TickedFigures } from '../shared/figure/useTickedFigures.ts'

/** The files that an export makes now, and the request for the engine. The request is null while something is missing or wrong. */
export function exportPlan(choices: ExportChoices, { prepared, isFresh }: TickedFigures) {
  const items = choices.items.filter((item) => choices.ticked[item.id])
  const files = filesToMake(choices, (id) => prepared[id]?.figure ?? null)
  const checked = items.map((item): CheckedFigure => {
    const { figure = null, layout = null, problem = '' } = prepared[item.id] ?? {}
    const others = items.filter((other) => other !== item).map((other) => choices.nameOf(other.id))
    return { id: item.id, name: item.name, nameError: fileNameError(choices.nameOf(item.id), others), figure, layout, problem }
  })
  const ready = files.length > 0 && items.every((item) => isFresh(item.id)) && checked.every((figure) => !figure.nameError)
  const request: Omit<FigureExport, 'old'> | null = ready
    ? {
        folder: choices.folder.id,
        dpi: choices.dpi,
        transparent: choices.transparent,
        svg_text: choices.svgText,
        figures: items.map(({ id }) => ({
          figure: id, width: choices.widthOf(id), name: choices.nameOf(id).trim(), marks: prepared[id].marks!, kinds: selectedFileKinds(choices.types, choices.csv),
        })),
      }
    : null
  return { items, files, checked, request }
}
