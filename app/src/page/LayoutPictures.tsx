import { round2 } from '../shared/figure/units.ts'
import { LAYOUT_ORDER, LAYOUTS, type LayoutId, type LayoutInfo } from './layouts.ts'

function layoutPath({ columns, rows, slots }: LayoutInfo): string {
  const width = (40 - 3 * (columns - 1)) / columns
  const height = (30 - 3 * (rows - 1)) / rows
  return slots
    .map(([column, row, span]) => {
      const x = round2(2 + column * (width + 3))
      const y = round2(2 + row * (height + 3))
      const rectWidth = round2(width * span + 3 * (span - 1))
      const rectHeight = round2(height)
      return `M${x} ${y}h${rectWidth}v${rectHeight}h${-rectWidth}z`
    })
    .join('')
}

const PATHS: Record<LayoutId, string> = {
  two: layoutPath(LAYOUTS.two),
  stack: layoutPath(LAYOUTS.stack),
  top: layoutPath(LAYOUTS.top),
  three: layoutPath(LAYOUTS.three),
  four: layoutPath(LAYOUTS.four),
  six: layoutPath(LAYOUTS.six),
}

interface LayoutPicturesProps {
  layout: LayoutId
  onChange: (layout: LayoutId) => void
  /** Compact toolbar buttons below the page instead of labelled cards in the right panel. */
  compact?: boolean
}

/** The six layout picture buttons, shared between Page Details and the bar below the page. */
export function LayoutPictures({ layout, onChange, compact = false }: LayoutPicturesProps) {
  if (compact) {
    return (
      <>
        {LAYOUT_ORDER.map((id) => {
          const { name } = LAYOUTS[id]
          return (
            <button
              key={id}
              type="button"
              className="tool page-lay-tool"
              aria-pressed={id === layout}
              title={name}
              aria-label={`Layout: ${name}`}
              onClick={() => onChange(id)}
            >
              <svg className="page-lay-svg" width={24} height={19} viewBox="0 0 44 34" aria-hidden="true">
                <path d={PATHS[id]} strokeWidth={2.2} />
              </svg>
            </button>
          )
        })}
      </>
    )
  }

  return (
    <div className="page-layouts" role="group" aria-label="Layout">
      {LAYOUT_ORDER.map((id) => {
        const { name } = LAYOUTS[id]
        return (
          <button
            key={id}
            type="button"
            className="page-lay"
            aria-pressed={id === layout}
            onClick={() => onChange(id)}
          >
            <svg className="page-lay-svg" width={44} height={34} viewBox="0 0 44 34" aria-hidden="true">
              <path d={PATHS[id]} strokeWidth={1.2} />
            </svg>
            {name}
          </button>
        )
      })}
    </div>
  )
}
