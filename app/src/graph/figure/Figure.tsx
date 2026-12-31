import { useId, useLayoutEffect, useRef } from 'react'
import type { Drawing, GraphSettings } from '../../shared/engine.ts'
import { joinWords } from '../../shared/text.ts'
import type { FigureLayout } from './figureLayout.ts'
import { paintCurves } from './paintCurves.ts'
import { plainText, richText } from './richText.ts'
import { symbolPath } from './symbols.ts'
import { DASH_SVG, GRID, INK, PT, round2 } from './units.ts'
import { hasLine, hasSymbol } from '../curves.ts'

const MAX_CANVAS_PX = 8000
const MAJOR_TICK_MM = 1.3
const MINOR_TICK_RATIO = 0.55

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

function RichSpans({ text, size }: { text: string; size: number }) {
  const pieces = richText(text)
  if (pieces.length === 0) return null
  if (pieces.length === 1 && pieces[0].shift === 0) return <>{pieces[0].text}</>

  const shiftOf = (index: number) => (index < 0 ? 0 : [0.2, 0, -0.36][pieces[index].shift + 1] * size)
  return (
    <>
      {pieces.map((piece, index) => {
        const dy = round2(shiftOf(index) - shiftOf(index - 1))
        const pieceSize = piece.shift === 0 ? size : round2(size * 0.72)
        return (
          <tspan key={index} dy={dy} fontSize={pieceSize}>
            {piece.text}
          </tspan>
        )
      })}
    </>
  )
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

function buildGridPath(settings: GraphSettings, drawing: Drawing, layout: FigureLayout): string {
  if (!settings.grid) return ''
  const { left, top, width, height } = layout.plot
  const right = left + width
  const bottom = top + height
  let path = ''

  for (const tick of drawing.y_axis.ticks) {
    const py = layout.y(tick.at, false)
    if (py > top + 0.1 && py < bottom - 0.1) {
      path += `M${round2(left)} ${round2(py)}H${round2(right)}`
    }
  }
  if (drawing.x_axis.kind !== 'names') {
    for (const tick of drawing.x_axis.ticks) {
      const px = layout.x(tick.at)
      if (px > left + 0.1 && px < right - 0.1) {
        path += `M${round2(px)} ${round2(top)}V${round2(bottom)}`
      }
    }
  }
  return path
}

function buildFramePath(settings: GraphSettings, drawing: Drawing, layout: FigureLayout): string {
  const { left, top, width, height } = layout.plot
  const right = left + width
  const bottom = top + height
  const hasRight = drawing.right_axis !== null
  const len = settings.ticks === 'outside' ? -MAJOR_TICK_MM : MAJOR_TICK_MM
  const small = len * MINOR_TICK_RATIO

  let path = `M${round2(left)} ${round2(top)}V${round2(bottom)}H${round2(right)}`
  if (settings.frame) {
    path += `V${round2(top)}H${round2(left)}`
  } else if (hasRight) {
    path += `M${round2(right)} ${round2(top)}V${round2(bottom)}`
  }

  const addLeftTick = (value: number, tickLen: number) => {
    const py = layout.y(value, false)
    if (!Number.isFinite(py) || py < top - 0.1 || py > bottom + 0.1) return
    path += `M${round2(left)} ${round2(py)}h${round2(tickLen)}`
    if (settings.frame && !hasRight && tickLen > 0) {
      path += `M${round2(right)} ${round2(py)}h${round2(-tickLen)}`
    }
  }

  const addRightTick = (value: number, tickLen: number) => {
    const py = layout.y(value, true)
    if (!Number.isFinite(py) || py < top - 0.1 || py > bottom + 0.1) return
    path += `M${round2(right)} ${round2(py)}h${round2(-tickLen)}`
  }

  const addBottomTick = (value: number, tickLen: number) => {
    const px = layout.x(value)
    if (!Number.isFinite(px) || px < left - 0.1 || px > right + 0.1) return
    path += `M${round2(px)} ${round2(bottom)}v${round2(-tickLen)}`
    if (settings.frame && tickLen > 0) {
      path += `M${round2(px)} ${round2(top)}v${round2(tickLen)}`
    }
  }

  for (const tick of drawing.y_axis.ticks) addLeftTick(tick.at, len)
  if (settings.small_ticks) {
    for (const value of drawing.y_axis.small_ticks) addLeftTick(value, small)
  }

  if (drawing.right_axis) {
    for (const tick of drawing.right_axis.ticks) addRightTick(tick.at, len)
    if (settings.small_ticks) {
      for (const value of drawing.right_axis.small_ticks) addRightTick(value, small)
    }
  }

  if (drawing.x_axis.kind !== 'names') {
    for (const tick of drawing.x_axis.ticks) addBottomTick(tick.at, len)
    if (settings.small_ticks) {
      for (const value of drawing.x_axis.small_ticks) addBottomTick(value, small)
    }
  }

  return path
}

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

  const gridPath = buildGridPath(settings, drawing, layout)
  const framePath = buildFramePath(settings, drawing, layout)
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
  const legend = layout.legend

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
        {gridPath && <path d={gridPath} fill="none" stroke={GRID} strokeWidth={0.18} />}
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
        fontSize={layout.fontSize}
        fill={INK}
        style={{ position: 'absolute', inset: 0, display: 'block', letterSpacing: 0 }}
      >
        <path d={framePath} fill="none" stroke={INK} strokeWidth={0.26} strokeLinecap="square" />

        <g textAnchor="middle">
          {layout.xTicks.map((tick, index) => (
            <text key={index} x={round2(tick.pos)} y={layout.xTickY}>
              {drawing.x_axis.kind === 'names' ? tick.text : <RichSpans text={tick.text} size={layout.fontSize} />}
            </text>
          ))}
          {drawing.x_axis.title && (
            <text x={layout.xTitlePos.x} y={layout.xTitlePos.y}>
              <RichSpans text={layout.titles.x} size={layout.fontSize} />
            </text>
          )}
          {drawing.y_axis.title && (
            <text transform={`translate(${layout.yTitlePos.x} ${layout.yTitlePos.y}) rotate(-90)`}>
              <RichSpans text={layout.titles.y} size={layout.fontSize} />
            </text>
          )}
          {drawing.right_axis?.title && layout.rightTitlePos && (
            <text transform={`translate(${layout.rightTitlePos.x} ${layout.rightTitlePos.y}) rotate(90)`}>
              <RichSpans text={layout.titles.right} size={layout.fontSize} />
            </text>
          )}
        </g>

        <g textAnchor="end">
          {layout.yTicks.map((tick, index) => (
            <text key={index} x={layout.yTickX} y={round2(tick.pos + layout.fontSize * 0.35)}>
              <RichSpans text={tick.text} size={layout.fontSize} />
            </text>
          ))}
        </g>

        {drawing.right_axis && layout.rightTicks.length > 0 && (
          <g textAnchor="start">
            {layout.rightTicks.map((tick, index) => (
              <text key={index} x={layout.rightTickX} y={round2(tick.pos + layout.fontSize * 0.35)}>
                <RichSpans text={tick.text} size={layout.fontSize} />
              </text>
            ))}
          </g>
        )}

        {legend && (
          <>
            <defs>
              <clipPath id={legendClipId}>
                <rect x={legend.x} y={legend.y} width={legend.width} height={legend.height} />
              </clipPath>
            </defs>
            <g clipPath={`url(#${legendClipId})`}>
              <rect
                x={legend.x}
                y={legend.y}
                width={legend.width}
                height={legend.height}
                fill="#ffffff"
                fillOpacity={0.85}
              />
              {layout.shown.map((curve, index) => {
                const style = layout.styleOf(curve)
                const rowY = legend.y + 0.6 + (index + 0.5) * legend.rowHeight
                const r = (style.size * PT) / 2
                const strokeW = round2(Math.max(0.2, r * 0.28))
                return (
                  <g key={curve.key}>
                    {showLine && (
                      <path
                        d={`M${round2(legend.x + 1)} ${round2(rowY)}h7`}
                        fill="none"
                        stroke={style.color}
                        strokeWidth={round2(style.width * PT)}
                        strokeDasharray={DASH_SVG[style.dash]}
                      />
                    )}
                    {showSymbol && (
                      <path
                        d={symbolPath(style.shape, legend.x + 4.5, rowY, r)}
                        fill={style.hollow ? '#ffffff' : style.color}
                        stroke={style.color}
                        strokeWidth={strokeW}
                        strokeLinejoin="round"
                      />
                    )}
                    <text x={round2(legend.x + 9.5)} y={round2(rowY + layout.fontSize * 0.35)}>
                      {legend.names[index]}
                    </text>
                  </g>
                )
              })}
            </g>
          </>
        )}

        {settings.notes.map((note, index) => (
          <text key={index} x={round2(note.x)} y={round2(note.y)}>
            <RichSpans text={note.text} size={layout.fontSize} />
          </text>
        ))}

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
