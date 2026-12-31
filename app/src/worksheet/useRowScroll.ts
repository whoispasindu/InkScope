import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

export const ROW_HEIGHT = 30
/** The width of the row numbers */
export const HEAD_WIDTH = 88
/** Browsers cannot draw an element that is much higher than this. */
const MOST_PIXELS = 10_000_000

/**
 * Scrolling for any number of rows. `top` is the distance from the first row in pixels, and it can be larger than the
 * scroll bar of the browser allows. Then the scroll bar moves in larger steps, but the wheel and the keys stay exact.
 */
export function useRowScroll(rows: number, headHeight: number) {
  const box = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState({ top: 0, left: 0, width: 800, height: 600 })
  const expected = useRef(-1)
  const content = headHeight + rows * ROW_HEIGHT
  const height = Math.min(content, MOST_PIXELS)
  const huge = content > MOST_PIXELS
  const last = Math.max(0, content - place.height)
  const factor = huge ? last / Math.max(1, height - place.height) : 1

  const scrollTo = useCallback(
    (top: number, left?: number) => {
      const element = box.current
      if (!element) return
      const next = Math.max(0, Math.min(last, top))
      if (left !== undefined) element.scrollLeft = left
      element.scrollTop = next / factor
      expected.current = element.scrollTop
      setPlace((now) => ({ ...now, top: huge ? next : element.scrollTop, left: element.scrollLeft }))
    },
    [last, factor, huge],
  )

  const onScroll = () => {
    const element = box.current
    if (!element) return
    const ours = Math.abs(element.scrollTop - expected.current) < 1
    expected.current = -1
    setPlace((now) => ({ ...now, left: element.scrollLeft, top: ours && huge ? now.top : Math.min(last, element.scrollTop * factor) }))
  }

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => setPlace((now) => ({ ...now, width: element.clientWidth, height: element.clientHeight }))
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    measure()
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    const element = box.current
    if (!element || !huge) return
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || !event.deltaY) return
      event.preventDefault()
      scrollTo(place.top + event.deltaY * (event.deltaMode ? ROW_HEIGHT : 1), element.scrollLeft + event.deltaX)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [huge, scrollTo, place.top])

  return { box, ...place, top: Math.min(place.top, last), contentHeight: height, scrollTo, onScroll }
}
