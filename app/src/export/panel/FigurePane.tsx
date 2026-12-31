import { Fold, Select } from '../../shared/controls.tsx'
import { PAPER_WIDTHS } from '../../shared/paper.ts'
import { useExport } from '../exportContext.ts'
import { figureFacts } from '../figureFacts.ts'

const WIDTH_OPTIONS: readonly (readonly [string, string])[] = [['0', 'As designed'], ...PAPER_WIDTHS]

const BACKGROUND_OPTIONS: readonly (readonly ['white' | 'transparent', string])[] = [
  ['white', 'White'],
  ['transparent', 'Transparent'],
]

const SVG_TEXT_OPTIONS: readonly (readonly ['text' | 'shapes', string])[] = [
  ['text', 'Text'],
  ['shapes', 'Shapes'],
]

/** Figure tab of Export Settings: paper width override, background/SVG text options and figure numbers. */
export function FigurePane() {
  const { choices, open } = useExport()
  const openItem = choices.openItem
  if (!openItem) return null

  const textHint = choices.svgText
    ? 'PDF files always include their fonts. In SVG, text stays easy to edit.'
    : 'PDF files always include their fonts. In SVG, shapes look the same everywhere, but you cannot edit the words.'

  const facts = open?.figure && open.marks ? figureFacts(open.figure, open.marks, choices.dpi) : []

  return (
    <>
      <Fold title={`Size of ${openItem.name}`}>
        <div className="rows">
          <label className="row">
            Width
            <Select
              value={String(choices.widthOf(openItem.id))}
              options={WIDTH_OPTIONS}
              label="Width"
              onChange={(value) => choices.setWidth(openItem.id, Number(value))}
            />
          </label>
        </div>
        <p className="hint">Text keeps its size in points. Only the space for the data changes.</p>
      </Fold>

      <Fold title="Background and text">
        <div className="rows">
          <label className="row">
            Background
            <Select
              value={choices.transparent ? 'transparent' : 'white'}
              options={BACKGROUND_OPTIONS}
              label="Background"
              onChange={(value) => choices.set({ transparent: value === 'transparent' })}
            />
          </label>
          <label className="row">
            Text in SVG
            <Select
              value={choices.svgText ? 'text' : 'shapes'}
              options={SVG_TEXT_OPTIONS}
              label="Text in SVG"
              onChange={(value) => choices.set({ svgText: value === 'text' })}
            />
          </label>
        </div>
        <p className="hint">{textHint}</p>
      </Fold>

      <Fold title={`Numbers of ${openItem.name}`}>
        <div className="rows plot-stat-rows">
          {facts.map(([label, value]) => (
            <div className="row plot-stat-row" key={label}>
              <span>{label}</span>
              <span className="value">{value}</span>
            </div>
          ))}
        </div>
      </Fold>
    </>
  )
}
