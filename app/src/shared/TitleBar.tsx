import { useEffect, useState } from 'react'
import { useApp } from './app.ts'
import { MenuButton, type MenuItem } from './controls.tsx'
import { askApp, type Appearance } from './engine.ts'
import './TitleBar.css'

export interface Menu {
  name: string
  items: MenuItem[]
}

const LOOKS: [Appearance, string][] = [['light', 'Light'], ['dark', 'Dark'], ['system', 'Same as this computer']]

/** The menus of the screen, and light or dark. The system draws its own window buttons over the end of this bar. */
export function TitleBar({ menus }: { menus: Menu[] }) {
  const { attempt } = useApp()
  const [look, setLook] = useState<Appearance>('system')
  useEffect(() => void askApp('appearance').then(setLook), [])
  const change = (value: Appearance) =>
    attempt(async () => {
      await askApp('setAppearance', value)
      setLook(value)
    })
  return (
    <header className={`title-bar ${window.inkscope.system}`}>
      <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true">
        <rect width="16" height="16" rx="4" fill="var(--main)" />
        <path d="M3 12.5C6 12 6.5 4 13 3.5" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
      <strong>InkScope</strong>
      {menus.map((menu) => (
        <MenuButton key={menu.name} items={menu.items}>{menu.name}</MenuButton>
      ))}
      <span className="space" />
      <MenuButton right className="tool" label="Appearance" title="Appearance" items={LOOKS.map(([id, text]) => ({ text, chosen: id === look, run: () => void change(id) }))}>
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z" />
          <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
        </svg>
      </MenuButton>
    </header>
  )
}
