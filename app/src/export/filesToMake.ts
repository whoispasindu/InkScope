import type { DrawnFigure, FileKind, Project } from '../shared/engine.ts'
import { round2 } from '../shared/figure/units.ts'
import { kindInfo } from '../shared/graphKinds.ts'
import type { IconName } from '../shared/iconPaths.ts'
import { PANELS } from '../shared/newFigure.ts'
import { many, whole } from '../shared/text.ts'
import type { ExportChoices } from './useExportChoices.ts'

/** Image and vector file types that a figure can be saved as. */
export type ImageFileKind = 'pdf' | 'svg' | 'png' | 'tiff'

/** Which of the four figure file types are ticked. */
export type FileTypeFlags = Record<ImageFileKind, boolean>

/** Exactly these types are ticked. */
export const typesOf = (kinds: readonly ImageFileKind[]) => Object.fromEntries(FILE_KINDS.map(({ id }) => [id, kinds.includes(id)])) as FileTypeFlags

/** Allowed resolutions for PNG and TIFF exports. */
export type DpiChoice = 150 | 300 | 600 | 1200

/** One page or graph that can be exported from the project. */
export interface ExportItem {
  id: string
  name: string
  isPage: boolean
  icon: IconName
  color: string
  label: string
  ownWidth: number
  ownHeight: number | null
}

/** One file that the export will write, shown in the table, button and dialogs. */
export interface PlannedFile {
  figureId: string
  from: string
  kind: FileKind
  name: string
  paper: string
  pixels: string
  background: string
  text: string
  info: string
}

/** Dimensions of a figure in millimetres; height may be null until a page is drawn. */
export interface FigureDimensions {
  width: number
  height: number | null
}

/** The four figure file types with their short plain-English reasons. */
export const FILE_KINDS: readonly { id: ImageFileKind; label: string; why: string }[] = [
  { id: 'pdf', label: 'PDF', why: 'For LaTeX and most journals' },
  { id: 'svg', label: 'SVG', why: 'To edit in a drawing program' },
  { id: 'png', label: 'PNG', why: 'For Word, slides and the web' },
  { id: 'tiff', label: 'TIFF', why: 'When a journal asks for it' },
]

/** Ready-made combinations of file types and resolution for common uses. */
export const MADE_FOR: readonly { name: string; kinds: readonly ImageFileKind[]; dpi: DpiChoice; hint: string }[] = [
  {
    name: 'A journal, print',
    kinds: ['pdf', 'tiff'],
    dpi: 600,
    hint: 'PDF keeps lines sharp at every size. TIFF is there when a journal asks for pixels.',
  },
  {
    name: 'A thesis in LaTeX',
    kinds: ['pdf'],
    dpi: 600,
    hint: 'One PDF that LaTeX can place.',
  },
  {
    name: 'Word or slides',
    kinds: ['png'],
    dpi: 300,
    hint: 'A picture that every program can open.',
  },
  {
    name: 'Editing later',
    kinds: ['svg'],
    dpi: 600,
    hint: 'Every line and word can still be changed in a drawing program.',
  },
]

/** Resolution choices for PNG and TIFF files. */
export const DPI_OPTIONS: readonly (readonly [string, string])[] = [
  ['150', '150 dpi, screen'],
  ['300', '300 dpi'],
  ['600', '600 dpi, print'],
  ['1200', '1200 dpi'],
]

/** All exportable figures in order: pages first, then single graphs. */
export function exportItems(project: Project): ExportItem[] {
  const pages: ExportItem[] = project.figures.map((page) => ({
    id: page.id,
    name: page.name,
    isPage: true,
    icon: 'layout',
    color: 'var(--icon-purple)',
    label: many(PANELS[page.layout], 'panel'),
    ownWidth: page.width,
    ownHeight: null,
  }))
  const graphs: ExportItem[] = project.graphs.map((graph) => {
    const info = kindInfo(graph.kind)
    return {
      id: graph.id,
      name: graph.name,
      isPage: false,
      icon: info.icon,
      color: info.color,
      label: info.name,
      ownWidth: graph.page.width,
      ownHeight: graph.page.height,
    }
  })
  return [...pages, ...graphs]
}

/** Converts a millimetre length at a given resolution into whole pixels. */
export function pixelsOf(mm: number, dpi: number): number {
  return Math.round((mm / 25.4) * dpi)
}

/** Formats pixel dimensions like "4,252 × 3,118", or "–" when height is not known yet. */
export function pixelSizeText(width: number, height: number | null, dpi: number): string {
  if (height === null) return '–'
  return `${whole(pixelsOf(width, dpi))} × ${whole(pixelsOf(height, dpi))}`
}

/** Formats paper dimensions like "180 × 132 mm", or only "180 mm" while a page is not drawn yet. */
export function paperSizeText(width: number, height: number | null): string {
  if (height === null) return `${round2(width)} mm`
  return `${round2(width)} × ${round2(height)} mm`
}

/** Best known paper dimensions for an item from its drawn figure or designed size. */
export function dimensionsOf(item: ExportItem, chosenWidth: number, drawn: DrawnFigure | null): FigureDimensions {
  if (drawn) return { width: drawn.width, height: drawn.height }
  if (chosenWidth > 0) return { width: chosenWidth, height: null }
  return { width: item.ownWidth, height: item.ownHeight }
}

/** Ordered list of file kinds selected for each figure, including CSV only when at least one figure type is ticked. */
export function selectedFileKinds(types: FileTypeFlags, csv: boolean): FileKind[] {
  const base = FILE_KINDS.filter((kind) => types[kind.id]).map((kind): FileKind => kind.id)
  return csv && base.length > 0 ? [...base, 'csv'] : base
}

/** The files to make, in the order of the figures. Used by the table, the button and the windows. */
export function filesToMake(choices: ExportChoices, drawn: (id: string) => DrawnFigure | null): PlannedFile[] {
  const kinds = selectedFileKinds(choices.types, choices.csv)
  const background = choices.transparent ? 'Transparent' : 'White'
  const svgTextLabel = choices.svgText ? 'Text' : 'Shapes'

  return choices.items
    .filter((item) => choices.ticked[item.id])
    .flatMap((item) => {
      const stem = choices.nameOf(item.id).trim()
      const size = dimensionsOf(item, choices.widthOf(item.id), drawn(item.id))
      const paper = paperSizeText(size.width, size.height)
      const px = pixelSizeText(size.width, size.height, choices.dpi)

      return kinds.map((kind): PlannedFile => {
        if (kind === 'csv') {
          return {
            figureId: item.id,
            from: item.name,
            kind,
            name: `${stem}_data.csv`,
            paper: '–',
            pixels: '–',
            background: '–',
            text: '–',
            info: 'Numbers',
          }
        }
        const vector = kind === 'pdf' || kind === 'svg'
        return {
          figureId: item.id,
          from: item.name,
          kind,
          name: `${stem}.${kind}`,
          paper,
          pixels: vector ? 'Sharp at any size' : px,
          background,
          text: kind === 'pdf' ? 'Text' : kind === 'svg' ? svgTextLabel : 'Pixels',
          info: vector ? paper : px === '–' ? '–' : `${px} px`,
        }
      })
    })
}
