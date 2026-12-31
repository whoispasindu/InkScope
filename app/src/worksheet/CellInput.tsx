import { useEffect, useRef, useState } from 'react'

interface CellInputProps {
  text: string
  left: number
  top: number
  width: number
  alignRight: boolean
  /** Null means that nothing changes. `move` is the next active cell in rows and columns. */
  onEnd: (text: string | null, move?: [number, number]) => void
}

/** The field over a cell while it is edited. */
export function CellInput({ text, left, top, width, alignRight, onEnd }: CellInputProps) {
  const [draft, setDraft] = useState(text)
  const input = useRef<HTMLInputElement>(null)
  const ended = useRef(false)
  useEffect(() => input.current?.focus(), [])
  const end = (value: string | null, move?: [number, number]) => {
    if (ended.current) return // Closing the field also takes the focus away, which would end it twice.
    ended.current = true
    onEnd(value, move)
  }
  return (
    <input
      ref={input}
      className="sheet-input"
      aria-label="Edit cell"
      spellCheck={false}
      value={draft}
      style={{ left, top, width, textAlign: alignRight ? 'right' : 'left' }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => end(draft)}
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') end(null)
        else if (event.key === 'Enter') end(draft, [event.shiftKey ? -1 : 1, 0])
        else if (event.key === 'Tab') end(draft, [0, event.shiftKey ? -1 : 1])
        else return
        event.preventDefault()
      }}
    />
  )
}
