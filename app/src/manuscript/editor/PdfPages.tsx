import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { AnnotationMode, OutputScale } from 'pdfjs-dist'
import { clamp } from '../../shared/figure/units.ts'
import { openPdf, type Pdf, type PdfPage } from './openPdf.ts'
import './pdfPages.css'

interface PdfPagesProps {
  /** The bytes of the PDF. A new array means a new PDF. */
  data: Uint8Array
  /** 1 is the real size on the screen (72 points are 96 pixels). 'width' fits the page into the width of the pane. */
  zoom: number | 'width'
  /** The user reads an old PDF, so the pages look a little gray. */
  old: boolean
  /** Scrolls to a page when this object changes. */
  goTo: { page: number } | null
  /** Tells how many pages there are, which page is in view, and the real zoom now. */
  onView: (view: { pages: number; page: number; zoom: number }) => void
  /** The PDF cannot be shown. */
  onProblem: (words: string) => void
}

const GAP = 12
const MAX_PIXELS = 16_000_000

function pageLayout(pdf: Pdf, zoom: PdfPagesProps['zoom'], width: number) {
  const widest = pdf.pages.reduce((max, { viewport }) => Math.max(max, viewport.width), 0)
  const scale = zoom === 'width' ? Math.max(1, width - 2 * GAP) / widest : zoom
  let top = GAP
  const pages = pdf.pages.map(({ viewport }) => {
    const height = Math.max(1, Math.round(viewport.height * scale))
    const page = { top, width: Math.max(1, Math.round(viewport.width * scale)), height, bottom: top + height }
    top = page.bottom + GAP
    return page
  })
  return { pages, zoom: scale }
}

type Layout = ReturnType<typeof pageLayout>

function firstPage(pages: Layout['pages'], top: number) {
  let low = 0
  let high = pages.length - 1
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (pages[middle].bottom <= top) low = middle + 1
    else high = middle
  }
  return low
}

function visiblePages({ pages }: Layout, top: number, bottom: number) {
  const first = firstPage(pages, top)
  let last = first
  let current = first
  let most = 0
  for (let i = first; i < pages.length && pages[i].top < bottom; i++) {
    const visible = Math.min(bottom, pages[i].bottom) - Math.max(top, pages[i].top)
    if (visible > most) {
      current = i
      most = visible
    }
    last = i
  }
  return { first: first - 1, last: last + 1, page: current + 1 }
}

function samePlace(before: Layout, after: Layout, top: number) {
  const index = firstPage(before.pages, top)
  const page = before.pages[index]
  const next = after.pages[index] ?? after.pages.at(-1)!
  const offset = top - page.top
  return next.top + (offset < 0 ? offset : offset * next.height / page.height)
}

function drawPage({ page, viewport }: PdfPage, zoom: number, ratio: number) {
  const { width, height } = viewport
  const scale = new OutputScale()
  scale.sx = scale.sy = ratio * zoom
  scale.limitCanvas(width, height, MAX_PIXELS, 32_767)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(width * scale.sx))
  canvas.height = Math.max(1, Math.floor(height * scale.sy))
  const task = page.render({
    canvas,
    viewport,
    transform: [canvas.width / width, 0, 0, canvas.height / height, 0, 0],
    annotationMode: AnnotationMode.DISABLE,
  })
  return { canvas, task }
}

interface PictureProps {
  pdf: Pdf | null
  index: number
  zoom: number
  ratio: number
  onProblem: PdfPagesProps['onProblem']
}

function Picture({ pdf, index, zoom, ratio, onProblem }: PictureProps) {
  const box = useRef<HTMLDivElement>(null)
  const release = useRef<(() => void) | null>(null)
  const failed = useEffectEvent(() => onProblem(`Page ${index + 1} of the PDF could not be drawn.`))

  useLayoutEffect(() => () => {
    release.current?.()
    release.current = null
  }, [])
  useLayoutEffect(() => {
    if (!pdf) return
    const sheet = pdf.pages[index]
    let stopped = false
    let drawing: ReturnType<typeof drawPage> | undefined

    const draw = async () => {
      if (stopped) return
      try {
        drawing = drawPage(sheet, zoom, ratio)
        await drawing.task.promise
        if (stopped) return
        // Swap the whole picture at once, even across several quick compiles.
        const { canvas } = drawing
        box.current!.replaceChildren(canvas)
        release.current?.()
        const forget = pdf.keep()
        release.current = () => {
          canvas.width = 0
          forget()
        }
      } catch {
        if (!stopped) failed()
      } finally {
        drawing = undefined
      }
    }

    // The scroll position may still change in the layout effect of the pane.
    queueMicrotask(draw)
    return () => {
      stopped = true
      drawing?.task.cancel()
      if (drawing) drawing.canvas.width = 0
      sheet.page.cleanup()
    }
  }, [pdf, index, zoom, ratio])

  return <div ref={box} className="pdf-picture" />
}

function usePaneSize(box: RefObject<HTMLDivElement | null>) {
  const [room, setRoom] = useState({ width: 0, height: 0, ratio: 1 })
  useLayoutEffect(() => {
    const pane = box.current!
    const measure = () => setRoom({ width: pane.clientWidth, height: pane.clientHeight, ratio: window.devicePixelRatio })
    const watch = new ResizeObserver(measure)
    watch.observe(pane)
    window.addEventListener('resize', measure)
    measure()
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [box])

  return room
}

export function PdfPages({ data, zoom, old, goTo, onView, onProblem }: PdfPagesProps) {
  const box = useRef<HTMLDivElement>(null)
  const { width, height, ratio } = usePaneSize(box)
  const [loaded, setLoaded] = useState<{ data: Uint8Array; pdf: Pdf } | null>(null)
  const [range, setRange] = useState({ first: 0, last: -1 })
  const problem = useEffectEvent(onProblem)
  const report = useEffectEvent(onView)

  useLayoutEffect(() => openPdf(data, (pdf) => setLoaded({ data, pdf }), problem), [data])

  const pdf = loaded?.data === data ? loaded.pdf : null
  const layout = useMemo(() => loaded && pageLayout(loaded.pdf, zoom, width), [loaded, zoom, width])
  const before = useRef<Layout | null>(null)
  const top = useRef(0)
  const jumped = useRef<PdfPagesProps['goTo']>(null)
  const reported = useRef<{ pdf: Pdf; page: number; zoom: number } | null>(null)

  useLayoutEffect(() => {
    if (!layout) return
    const pane = box.current!
    if (pdf && goTo && goTo !== jumped.current && Number.isFinite(goTo.page)) {
      const index = clamp(Math.trunc(goTo.page) - 1, 0, layout.pages.length - 1)
      pane.scrollTop = layout.pages[index].top - GAP
    } else if (before.current && before.current.zoom !== layout.zoom) {
      pane.scrollTop = samePlace(before.current, layout, top.current)
    }
    if (pdf) jumped.current = goTo
    before.current = layout

    const scroll = () => {
      top.current = pane.scrollTop
      const next = visiblePages(layout, top.current, top.current + pane.clientHeight)
      setRange((now) => now.first === next.first && now.last === next.last ? now : next)
      const last = reported.current
      if (pdf && (last?.pdf !== pdf || last.page !== next.page || last.zoom !== layout.zoom)) {
        reported.current = { pdf, page: next.page, zoom: layout.zoom }
        report({ pages: layout.pages.length, page: next.page, zoom: layout.zoom })
      }
    }
    scroll()
    pane.addEventListener('scroll', scroll)
    return () => pane.removeEventListener('scroll', scroll)
  }, [layout, goTo, pdf, height])

  return (
    <div ref={box} className={`pdf-pages${old ? ' old' : ''}`} tabIndex={0} role="region" aria-label="Pages of the PDF">
      <div className="pdf-stack" style={{ gap: GAP, padding: GAP }}>
        {layout?.pages.map(({ width, height }, index) => (
          <div key={index} className="pdf-page" role="img" aria-label={`Page ${index + 1} of ${layout.pages.length}`} style={{ width, height }}>
            {index >= range.first && index <= range.last && (
              <Picture pdf={pdf} index={index} zoom={layout.zoom} ratio={ratio} onProblem={onProblem} />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
