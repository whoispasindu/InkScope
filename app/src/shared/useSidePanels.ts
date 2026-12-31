import { useEffect, useState } from 'react'

/** The same widths as in shared.css: below them a side panel lies over the table. */
const LEFT_FITS = 940
const RIGHT_FITS = 1160

/** Which side panels are open. Until the user decides, a panel is open if the window is wide enough. */
export function useSidePanels() {
  const [width, setWidth] = useState(() => window.innerWidth)
  const [left, setLeft] = useState<boolean | null>(null)
  const [right, setRight] = useState<boolean | null>(null)
  useEffect(() => {
    const measure = () => setWidth(window.innerWidth)
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  const showLeft = left ?? width >= LEFT_FITS
  const showRight = right ?? width >= RIGHT_FITS
  return {
    showLeft,
    showRight,
    /** True if the left panel covers the table, so it should close after a choice. */
    leftCovers: width < LEFT_FITS,
    setLeft,
    setRight,
    toggleLeft: () => {
      setLeft(!showLeft)
      if (width < RIGHT_FITS) setRight(false)
    },
    toggleRight: () => {
      setRight(!showRight)
      if (width < LEFT_FITS) setLeft(false)
    },
  }
}
