import { useId, useLayoutEffect, useMemo, useRef } from 'react'
import type { Drawing, GraphSettings } from '../engine.ts'
import { joinWords } from '../text.ts'
import type { FigureLayout } from './figureLayout.ts'
import { figureMarks, type MarkLines } from './figureMarks.ts'
import { MarkTexts } from './MarkTexts.tsx'
import { paintCurves } from './paintCurves.ts'
import { LIGHT } from './paintGroups.ts'
import { plainText } from './richText.ts'
import { symbolPath } from './symbols.ts'
import { DASH_SVG, INK, PT, round2 } from './units.ts'
import { hasLine, hasSymbol, isSpread } from './curves.ts'

const MAX_CANVAS_PX = 8000
/** A box in the legend, in millimetres, as in `final_figure.py` */
const KEY_BOX = { width: 4.5, height: 2.4 }

export interface FigureProps {
  settings: GraphSettings
  drawing: Drawing
  layout: FigureLayout
  /** Screen pixels for each millimetre on the page. */
  zoom: number
  selectedKey?: string | null
  /** Highlighted point in millimetres on the page. */
  mark?: { x: number; y: number } | null
  /** When true, also draws dashed reader lines through `mark`. */
  cross?: boolean
}

function figureAriaLabel(drawing: Drawing, layout: FigureLayout): string {
  const xTitle = plainText(drawing.x_axis.title).trim()
  const yTitle = plainText(drawing.y_axis.title).trim()
  const rightTitle = drawing.right_axis ? plainText(drawing.right_axis.title).trim() : ''

  let summary = 'Graph'
  if (yTitle && xTitle) summary = `${yTitle} against ${xTitle}`
  else if (yTitle) summary = yTitle
  else if (xTitle) summary = xTitle
  if (rightTitle) summary += ` and ${rightTitle}`

  const names = layout.shown.map((curve) => layout.nameOf(curve)).filter(Boolean)
  return names.length > 0 ? `${summary}. ${joinWords(names)}.` : `${summary}.`
}

const linePath = ({ ends }: MarkLines) => ends.map(([x1, y1, x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`).join('')

/** Draws a figure page in millimetres: paper and grid SVG, curves canvas, then frame, labels, legend and notes SVG. */
export function Figure({ settings, drawing, layout, zoom, selectedKey = null, mark = null, cross = false }: FigureProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const legendClipId = useId()

  const pageWidth = layout.page.width
  const pageHeight = layout.page.height
  const cssWidth = round2(pageWidth * zoom)
  const cssHeight = round2(pageHeight * zoom)

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  const maxScale = Math.min(MAX_CANVAS_PX / Math.max(pageWidth, 1e-6), MAX_CANVAS_PX / Math.max(pageHeight, 1e-6))
  const scale = Math.min(zoom * dpr, maxScale)
  const pixelWidth = Math.max(1, Math.min(MAX_CANVAS_PX, Math.round(pageWidth * scale)))
  const pixelHeight = Math.max(1, Math.min(MAX_CANVAS_PX, Math.round(pageHeight * scale)))

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, pixelWidth, pixelHeight)
    ctx.setTransform(pixelWidth / pageWidth, 0, 0, pixelHeight / pageHeight, 0, 0)
    paintCurves(ctx, settings, drawing, layout, selectedKey)
  }, [pixelWidth, pixelHeight, pageWidth, pageHeight, settings, drawing, layout, selectedKey])

  const marks = useMemo(() => figureMarks(settings, drawing, layout), [settings, drawing, layout])
  const ariaLabel = figureAriaLabel(drawing, layout)

  const { left, top, width, height } = layout.plot
  const right = left + width
  const bottom = top + height
  const markVisible =
    mark !== null &&
    Number.isFinite(mark.x) &&
    Number.isFinite(mark.y) &&
    mark.x >= left - 0.1 &&
    mark.x <= right + 0.1 &&
    mark.y >= top - 0.1 &&
    mark.y <= bottom + 0.1

  const showLine = hasLine(settings.kind)
  const showSymbol = hasSymbol(settings.kind)
  const { legend } = marks

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      style={{
        position: 'relative',
        width: cssWidth,
        height: cssHeight,
        background: '#ffffff',
        userSelect: 'none',
      }}
    >
      <svg
        viewBox={`0 0 ${pageWidth} ${pageHeight}`}
        width={cssWidth}
        height={cssHeight}
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, display: 'block' }}
      >
        <rect x={0} y={0} width={pageWidth} height={pageHeight} fill="#ffffff" />
        <path d={linePath(marks.grid)} fill="none" stroke={marks.grid.color} strokeWidth={marks.grid.width} />
      </svg>

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, width: cssWidth, height: cssHeight, display: 'block' }}
      />

      <svg
        viewBox={`0 0 ${pageWidth} ${pageHeight}`}
        width={cssWidth}
        height={cssHeight}
        aria-hidden="true"
        fontFamily={layout.fontFamily}
        style={{ position: 'absolute', inset: 0, display: 'block', letterSpacing: 0 }}
      >
        <path d={linePath(marks.frame)} fill="none" stroke={marks.frame.color} strokeWidth={marks.frame.width} strokeLinecap="square" />
        <path d={linePath(marks.marks)} fill="none" stroke={marks.marks.color} strokeWidth={marks.marks.width} strokeLinecap="square" />
        <MarkTexts texts={marks.texts} />

        {legend && (
          <>
            <defs>
              <clipPath id={legendClipId}>
                <rect x={legend.box.left} y={legend.box.top} width={legend.box.width} height={legend.box.height} />
              </clipPath>
            </defs>
            <g clipPath={`url(#${legendClipId})`}>
              <rect x={legend.box.left} y={legend.box.top} width={legend.box.width} height={legend.box.height} fill="#ffffff" fillOpacity={0.85} />
              {legend.keys.map((key, index) => {
                const style = layout.styleOf(layout.legend!.curves[index])
                const r = (style.size * PT) / 2
                return (
                  <g key={key.curve}>
                    {isSpread(settings.kind) && (
                      <rect x={(key.left + key.right) / 2 - KEY_BOX.width / 2} y={key.y - KEY_BOX.height / 2} {...KEY_BOX} fill={style.color} fillOpacity={LIGHT} stroke={style.color} strokeWidth={round2(style.width * PT)} />
                    )}
                    {showLine && (
                      <path d={`M${key.left} ${key.y}H${key.right}`} fill="none" stroke={style.color} strokeWidth={round2(style.width * PT)} strokeDasharray={DASH_SVG[style.dash]} />
                    )}
                    {showSymbol && (
                      <path
                        d={symbolPath(style.shape, (key.left + key.right) / 2, key.y, r)}
                        fill={style.hollow ? '#ffffff' : style.color}
                        stroke={style.color}
                        strokeWidth={round2(Math.max(0.2, r * 0.28))}
                        strokeLinejoin="round"
                      />
                    )}
                  </g>
                )
              })}
              <MarkTexts texts={legend.texts} />
            </g>
          </>
        )}

        {cross && markVisible && mark && (
          <path
            d={`M${round2(mark.x)} ${round2(top)}V${round2(bottom)}M${round2(left)} ${round2(mark.y)}H${round2(right)}`}
            fill="none"
            stroke="#566072"
            strokeWidth={0.2}
            strokeDasharray="1 0.8"
          />
        )}

        {markVisible && mark && (
          <circle cx={round2(mark.x)} cy={round2(mark.y)} r={1.9} fill="none" stroke={INK} strokeWidth={0.35} />
        )}
      </svg>
    </div>
  )
}
