import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon.tsx'
import { useAway } from './useAway.ts'

export interface MenuItem {
  text: string
  run: () => void
  /** Shown on the right, such as “Ctrl+Z” */
  keys?: string
  off?: boolean
  /** For a menu where one item is chosen */
  chosen?: boolean
  /** Shown before the text, such as a curve sample */
  before?: ReactNode
  /** A second line that explains the item */
  more?: string
  /** Stable key when two items can have the same text */
  id?: string
}

/** The items of an open menu. Arrow keys move through them, and `close` runs before the chosen one. */
function MenuItems({ items, close }: { items: MenuItem[]; close: () => void }) {
  return items.map((item) => (
    <button
      key={item.id ?? item.text}
      role={item.chosen === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={item.chosen}
      disabled={item.off}
      onClick={() => {
        close()
        item.run()
      }}
    >
      {item.before}
      <span className={item.more ? 'menu-two' : 'cut'}>
        {item.more ? <strong>{item.text}</strong> : item.text}
        {item.more && <small>{item.more}</small>}
      </span>
      {item.keys && <span className="keys">{item.keys}</span>}
      {item.chosen && <Icon name="tick" />}
    </button>
  ))
}

/** Moves the focus through the items in `box`. Returns false if the key does something else. */
function moveInMenu(event: React.KeyboardEvent, box: HTMLElement | null): boolean {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
  if (!step) return false
  event.preventDefault()
  const buttons = [...(box?.querySelectorAll<HTMLButtonElement>('[role^=menuitem]:not(:disabled)') ?? [])]
  const now = buttons.indexOf(document.activeElement as HTMLButtonElement)
  buttons.at((now + step + (now < 0 && step < 0 ? 1 : 0)) % buttons.length)?.focus()
  return true
}

/** A button with a list below it. Arrow keys move through the list. */
export function MenuButton({ items, label, title, className, right, children }: { items: MenuItem[]; label?: string; title?: string; className?: string; right?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const box = useAway<HTMLDivElement>(open, () => setOpen(false))
  const move = (event: React.KeyboardEvent) => {
    if (open) return void moveInMenu(event, box.current)
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    setOpen(true)
  }
  return (
    <div className="anchor" ref={box} onKeyDown={move}>
      <button className={className} title={title} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {children}
      </button>
      {open && (
        <div className={right ? 'pop menu right' : 'pop menu'} role="menu">
          <MenuItems items={items} close={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}

/** The menu of the right mouse button, beside the mouse and always inside the window. */
export function PointMenu({ x, y, items, label, onClose }: { x: number; y: number; items: MenuItem[]; label: string; onClose: () => void }) {
  const box = useAway<HTMLDivElement>(true, onClose)
  const [place, setPlace] = useState({ left: x, top: y })
  useLayoutEffect(() => {
    const { width, height } = box.current!.getBoundingClientRect()
    setPlace({ left: Math.max(4, Math.min(x, window.innerWidth - width - 4)), top: Math.max(4, Math.min(y, window.innerHeight - height - 4)) })
    box.current!.focus()
  }, [box, x, y])
  return (
    <div className="pop menu point-menu" role="menu" aria-label={label} tabIndex={-1} ref={box} style={place} onKeyDown={(event) => moveInMenu(event, box.current)} onContextMenu={(event) => event.preventDefault()}>
      <MenuItems items={items} close={onClose} />
    </div>
  )
}

export function Select<T extends string>({ value, options, label, onChange }: { value: T; options: readonly (readonly [T, string])[]; label?: string; onChange: (value: T) => void }) {
  return (
    <span className="select">
      <select value={value} aria-label={label} onChange={(event) => onChange(event.target.value as T)}>
        {options.map(([id, text]) => (
          <option key={id} value={id}>{text}</option>
        ))}
      </select>
      <Icon name="updown" />
    </span>
  )
}

export function Segments<T extends string>({ value, options, label, onChange }: { value: T | null; options: readonly (readonly [T, string])[]; label: string; onChange: (value: T) => void }) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{text}</button>
      ))}
    </div>
  )
}

export function Switch({ on, label, off, onChange }: { on: boolean; label: string; off?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button className="switch" role="switch" aria-checked={on} aria-label={label} disabled={off} onClick={() => onChange(!on)}>
      <span />
    </button>
  )
}

/** A part of a settings panel that can be folded. */
export function Fold({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <section>
      <button className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{title}</span>
        <Icon name={open ? 'up' : 'down'} size={15} />
      </button>
      {open && children}
    </section>
  )
}

/** An input that keeps what is typed until Enter or until it loses the focus. Escape brings the old text back. `data-saved` lets Ctrl+Z undo the last change of the project. */
export function TextField({ value, onDone, label, placeholder, mono, numeric, longest }: { value: string; onDone: (value: string) => void; label?: string; placeholder?: string; mono?: boolean; numeric?: boolean; longest?: number }) {
  const [draft, setDraft] = useState<string | null>(null)
  const done = () => {
    if (draft !== null && draft !== value) onDone(draft)
    setDraft(null)
  }
  return (
    <input
      aria-label={label}
      placeholder={placeholder}
      data-saved={draft === null ? '' : undefined}
      maxLength={longest}
      value={draft ?? value}
      spellCheck={false}
      inputMode={numeric ? 'numeric' : undefined}
      style={mono ? { fontFamily: 'var(--mono)' } : undefined}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={done}
      onKeyDown={(event) => {
        if (event.key === 'Enter') done()
        if (event.key === 'Escape') setDraft(null)
      }}
    />
  )
}

/** How far a long job is. `done` is between 0 and 1. */
export function ProgressBar({ label, done }: { label: string; done: number }) {
  const percent = Math.round(done * 100)
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div style={{ width: `${percent}%` }} />
    </div>
  )
}

/** A window over the screen. The focus starts inside and cannot leave it with Tab. */
export function Dialog({ title, width, onClose, children }: { title: string; width: number; onClose?: () => void; children: ReactNode }) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    if (!box.current?.contains(before)) (box.current?.querySelector<HTMLElement>('input, button') ?? box.current)?.focus()
    return () => before?.focus()
  }, [])
  const key = (event: React.KeyboardEvent) => {
    event.stopPropagation()
    if (event.key === 'Escape') onClose?.()
    if (event.key !== 'Tab') return
    const parts = [...(box.current?.querySelectorAll<HTMLElement>('input, textarea, button:not(:disabled), select, [tabindex="0"]') ?? [])]
    const edge = event.shiftKey ? parts[0] : parts.at(-1)
    if (document.activeElement !== edge && box.current?.contains(document.activeElement)) return
    event.preventDefault()
    ;(event.shiftKey ? parts.at(-1) : parts[0])?.focus()
  }
  return (
    <div className="veil">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={box} style={{ width }} onKeyDown={key}>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>
  )
}
