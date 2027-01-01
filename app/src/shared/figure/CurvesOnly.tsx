import { useLayoutEffect, useRef } from 'react'
import type { Drawing, GraphSettings } from '../engine.ts'
import { layoutFigure } from './figureLayout.ts'
import { paintCurves } from './paintCurves.ts'
import { curveStyle } from './curves.ts'

const WIDTH = 96
const HEIGHT = 46

/** A small picture of the curves without axes and text, for choosing a type of graph. */
export function CurvesOnly({ settings, drawing }: { settings: GraphSettings; drawing: Drawing }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const element = canvas.current!
    const pen = element.getContext('2d')!
    const sharp = window.devicePixelRatio || 1
    element.width = WIDTH * sharp
    element.height = HEIGHT * sharp
    // Thicker than on the page, because the picture is so small.
    const styles = Object.fromEntries(drawing.curves.map((curve) => [curve.key, { ...curveStyle(settings, curve), width: 2.5, size: drawing.curves[0].x.length > 60 ? 4 : 7 }]))
    const simple = { ...settings, styles, legend: false, page: { ...settings.page, width: 80, height: 48, size: 4 } }
    const layout = layoutFigure(simple, drawing)
    const { left, top, width, height } = layout.plot
    pen.scale(element.width / (width + 2), element.height / (height + 2))
    pen.translate(1 - left, 1 - top)
    paintCurves(pen, simple, drawing, layout)
  }, [settings, drawing])
  return <canvas ref={canvas} aria-hidden="true" style={{ width: '100%', maxWidth: WIDTH, height: HEIGHT }} />
}
