import type { PageStyle } from './engine.ts'

/** The choices for size and text that a graph, a page and an export have in common */
export const PAPER_WIDTHS = [
  ['85', '85 mm, one column'],
  ['120', '120 mm, middle'],
  ['180', '180 mm, two columns'],
] as const

export const FONTS: readonly (readonly [PageStyle['font'], string])[] = [
  ['Arial', 'Arial'],
  ['Times New Roman', 'Times New Roman'],
]

export const TEXT_SIZES: readonly (readonly [string, string])[] = ['5', '6', '7', '8', '9', '10', '12', '14', '18'].map((size) => [size, `${size} pt`])
