import { useState, type KeyboardEvent } from 'react'
import { MenuButton, type MenuItem } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import { COLUMNS } from '../shared/library/libraryView.ts'
import { useAway } from '../shared/useAway.ts'
import { useLibraryContext } from './libraryContext.ts'
import { COLUMN_LABELS } from './libraryList.ts'

/** Top toolbar of the Library tab: New item, Import references, search and columns picker. */
export function LibraryToolbar() {
  const { library, view, setWords, openNewItem, openImportFile, openImportAgain, openHowToExport } = useLibraryContext()
  const lastImport = library.imports[0]
  const importItems: MenuItem[] = [
    { text: 'Choose a .bib file…', run: openImportFile },
    ...(lastImport ? [{ text: `Import “${lastImport.name}” again…`, run: openImportAgain }] : []),
    { text: 'How do I get a .bib file?', run: openHowToExport },
  ]

  return (
    <div className="library-toolbar">
      <button className="library-new-btn" onClick={() => openNewItem()}>
        <span className="library-new-badge" aria-hidden="true">
          <Icon name="plus" size={14} />
        </span>
        New item
      </button>
      <MenuButton className="box library-import-btn" items={importItems}>
        <Icon name="import" size={16} />
        Import references
        <Icon name="down" size={14} />
      </MenuButton>
      <span className="project-space" />
      <div className="library-search">
        <Icon name="search" size={16} />
        <input
          type="search"
          data-library-search=""
          value={view.words}
          placeholder="Search title, author, year, key, notes"
          aria-label="Search the library"
          onChange={(event) => setWords(event.target.value)}
        />
      </div>
      <ColumnsMenu />
    </div>
  )
}

function ColumnsMenu() {
  const { view, toggleColumn } = useLibraryContext()
  const [open, setOpen] = useState(false)
  const box = useAway<HTMLDivElement>(open, () => setOpen(false))

  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      event.preventDefault()
      setOpen(true)
      return
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const buttons = [...(box.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]:not(:disabled)') ?? [])]
    if (!buttons.length) return
    const now = buttons.indexOf(document.activeElement as HTMLButtonElement)
    buttons.at((now + step + (now < 0 && step < 0 ? 1 : 0)) % buttons.length)?.focus()
  }

  return (
    <div className="anchor" ref={box} onKeyDown={onKeyDown}>
      <button
        className="tool"
        title="Choose columns"
        aria-label="Choose columns"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="settings" />
      </button>
      {open && (
        <div className="pop menu right library-cols-menu" role="menu" aria-label="Columns">
          {COLUMNS.map((col) => {
            const on = col === 'title' || view.columns.includes(col)
            return (
              <button
                key={col}
                role="menuitemcheckbox"
                aria-checked={on}
                disabled={col === 'title'}
                onClick={() => toggleColumn(col)}
              >
                <span>{COLUMN_LABELS[col]}</span>
                <span className={on ? 'library-col-tick' : 'library-col-tick off'}>
                  <Icon name="tick" size={16} />
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
