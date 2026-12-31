import { useEffect, useRef } from 'react'

/** Closes a menu or small window after a click outside it, or after Escape. */
export function useAway<T extends HTMLElement>(open: boolean, close: () => void) {
  const box = useRef<T>(null)
  useEffect(() => {
    if (!open) return
    const click = (event: MouseEvent) => box.current?.contains(event.target as Node) || close()
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    window.addEventListener('mousedown', click)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('mousedown', click)
      window.removeEventListener('keydown', key, true)
    }
  })
  return box
}
