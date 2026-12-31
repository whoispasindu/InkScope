import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Rulers } from './Rulers.tsx'
import './stage.css'
import { MARGIN, type Zoom } from './useZoom.ts'

/** Where things are on the desk, in pixels */
export interface DeskPlace {
  /** The upper left corner of the page */
  place: { left: number; top: number }
  desk: { width: number; height: number }
  /** The part that is visible now, and the element that scrolls */
  view: { left: number; top: number; width: number; height: number; box: { current: HTMLDivElement | null } }
}

interface DeskProps {
  zoom: Zoom
  page: { width: number; height: number }
  children: (place: DeskPlace) => ReactNode
  /** Over the desk, such as a message. It does not scroll. */
  over?: ReactNode
}

/** A desk with rulers in millimetres. It scrolls, and Ctrl with the wheel zooms. */
export function Desk({ zoom: { zoom, room, setRoom, zoomBy }, page, children, over }: DeskProps) {
  const box = useRef<HTMLDivElement>(null)
  const [scroll, setScroll] = useState({ left: 0, top: 0 })
  const width = page.width * zoom
  const height = page.height * zoom
  const desk = { width: Math.max(room.width, width + MARGIN), height: Math.max(room.height, height + MARGIN) }
  const left = Math.round((desk.width - width) / 2)
  const top = Math.round((desk.height - height) / 2)

  useLayoutEffect(() => {
    const element = box.current!
    const measure = () => setRoom(element.clientWidth, element.clientHeight)
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    measure()
    return () => watch.disconnect()
  }, [setRoom])

  // The middle of the view stays in the middle when the zoom changes.
  const before = useRef({ zoom, left, top })
  useLayoutEffect(() => {
    const old = before.current
    const element = box.current!
    before.current = { zoom, left, top }
    if (old.zoom === zoom) return
    const middle = (start: number, size: number, from: number, to: number) => ((start + size / 2 - from) / old.zoom) * zoom + to - size / 2
    element.scrollTo(middle(element.scrollLeft, element.clientWidth, old.left, left), middle(element.scrollTop, element.clientHeight, old.top, top))
  }, [zoom, left, top])

  const wheel = useRef(zoomBy)
  useEffect(() => {
    wheel.current = zoomBy
  })
  useEffect(() => {
    const element = box.current!
    const turn = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      wheel.current(Math.exp(-event.deltaY * 0.0015))
    }
    element.addEventListener('wheel', turn, { passive: false })
    return () => element.removeEventListener('wheel', turn)
  }, [])

  return (
    <div className="desk">
      <Rulers zoom={zoom} page={page} left={left - scroll.left} top={top - scroll.top} room={room} />
      <div ref={box} className="desk-scroll" onScroll={(event) => setScroll({ left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop })} tabIndex={-1}>
        <div style={{ position: 'relative', width: desk.width, height: desk.height }}>{children({ place: { left, top }, desk, view: { ...room, ...scroll, box } })}</div>
      </div>
      {over}
    </div>
  )
}
