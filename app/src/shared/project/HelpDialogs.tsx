import { Fragment } from 'react'
import { Dialog } from '../controls.tsx'
import { keys } from '../text.ts'
import './project.css'

/** Six short steps explaining how to work with data in the Worksheet screen. */
export function ShortGuide({ onClose }: { onClose: () => void }) {
  const steps = [
    {
      title: 'Import your data',
      body: 'Click Import data or drop CSV, text or Excel files anywhere in the window. InkScope keeps your original files untouched.',
    },
    {
      title: 'Move and select',
      body: 'Click any cell or use the arrow keys to move around. Drag across cells, or hold Shift with the arrow keys, to select a block. Click a column heading to select the whole column.',
    },
    {
      title: 'Edit with undo',
      body: `Press Enter, press F2, or double-click a cell to edit it. Edited cells turn yellow and show their old value when you point at them. Press ${keys('Ctrl+Z')} to undo any change.`,
    },
    {
      title: 'Sort and filter',
      body: 'Use Sort and Filter in the toolbar to order rows or show only the rows that match. Sorting and filtering change only the view, and row numbers stay with their data.',
    },
    {
      title: 'Add a formula column',
      body: (
        <>
          Click Formula to calculate a new column from columns to its left, for example <code>B * 2</code> or <code>sqrt(B^2 + C^2)</code>. It updates by itself when the numbers change.
        </>
      ),
    },
    {
      title: 'Saved on this computer',
      body: 'Everything is saved by itself in your project folder on this computer. You can copy, back up or move that folder at any time.',
    },
  ]

  return (
    <Dialog title="Short guide" width={560} onClose={onClose}>
      <ol className="guide">
        {steps.map((step, index) => (
          <li key={step.title}>
            <span className="guide-num" aria-hidden="true">
              {index + 1}
            </span>
            <div>
              <strong>{step.title}</strong>
              <p>{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="foot">
        <button type="button" className="main" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  )
}

/** Reference list of keyboard shortcuts for the Worksheet screen. */
export function ShortcutList({ onClose }: { onClose: () => void }) {
  const shortcuts: [string, string][] = [
    ['Move', 'Arrow keys'],
    ['To the edge', keys('Ctrl+Arrow')],
    ['First and last cell', `${keys('Ctrl+Home')}, ${keys('Ctrl+End')}`],
    ['One screen', 'Page Up, Page Down'],
    ['Select more', keys('Shift+Arrow')],
    ['Select all', keys('Ctrl+A')],
    ['Whole column', keys('Ctrl+Space')],
    ['Whole row', keys('Shift+Space')],
    ['Edit cell', 'Enter or F2'],
    ['Stop editing', 'Escape'],
    ['Clear cells', 'Delete'],
    ['Copy, cut, paste', `${keys('Ctrl+C')}, ${keys('Ctrl+X')}, ${keys('Ctrl+V')}`],
    ['Fill down', keys('Ctrl+D')],
    ['Undo, redo', `${keys('Ctrl+Z')}, ${keys('Ctrl+Y')}`],
    ['Search this project', keys('Ctrl+K')],
    ['Import data', keys('Ctrl+I')],
    ['Export a graph or a page', keys('Ctrl+E')],
    ['Open another project', keys('Ctrl+O')],
    ['Rename a sheet', 'F2 on its tab'],
  ]

  return (
    <Dialog title="Keyboard shortcuts" width={520} onClose={onClose}>
      <dl className="shortcuts">
        {shortcuts.map(([action, shortcut]) => (
          <Fragment key={action}>
            <dt>{action}</dt>
            <dd>{shortcut}</dd>
          </Fragment>
        ))}
      </dl>
      <div className="foot">
        <button type="button" className="main" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  )
}
