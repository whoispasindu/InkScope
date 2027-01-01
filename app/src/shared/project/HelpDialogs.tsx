import { Fragment } from 'react'
import { Dialog } from '../controls.tsx'
import { keys } from '../text.ts'
import './project.css'

/** Short steps from the first file to a figure in a paper. */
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
      title: 'Make a graph',
      body: 'Open the Graph tab and choose a type. InkScope suggests the columns. Click a part of the graph to change it on the right. A graph uses the columns of one sheet, so put curves from two files in one sheet first.',
    },
    {
      title: 'Calculate results',
      body: 'Open the Analysis tab for statistics, areas, the highest value, a line or a curve through your points, peaks, or a smoother curve. A report follows its data: change a value and the numbers change too. In a graph, choose “Select a part of the curve” to analyze only that part.',
    },
    {
      title: 'Compare groups',
      body: 'In the Analysis tab, choose “Compare groups” and say your question. InkScope checks your data and shows what each test needs, and you choose the test. Then click “Use results” and “Show in a graph, with marks” to draw a box plot with the stars or p values of that test.',
    },
    {
      title: 'Leave out a bad value',
      body: 'Right-click a cell, or click a point in a graph or report, and choose Exclude. Write why. The value stays in the sheet in gray, and no graph or report uses it until you put it back.',
    },
    {
      title: 'Put graphs on a page',
      body: 'Click New page, choose a layout and add a graph to each panel. Drag a panel to swap it with another. Letters, equal axes and one text size are added for you. The bar below tells you what a reader would notice.',
    },
    {
      title: 'Export for your paper',
      body: `Press ${keys('Ctrl+E')}. Choose the width that your journal asks for and the file types: PDF, SVG, PNG or TIFF. The picture shows the final figure, exactly as it is saved. To save a sheet, use File, Save this sheet as CSV.`,
    },
    {
      title: 'Write your LaTeX paper',
      body: `On the Manuscript tab, start a new paper, or choose the folder of your paper or a ZIP file from Overleaf. Write in the Code Editor or in the Visual Editor: both show the same text, and the PDF is beside it. Press ${keys('Ctrl+Enter')} to make the PDF again. It works without the internet.`,
    },
    {
      title: 'Link numbers and graphs',
      body: 'Press Number in the editor to put a result into a sentence. In LaTeX it is a name, such as \\meanA{}. When your data changes, “Review changes” shows the old and the new numbers. The paper gets the new ones only after you approve.',
    },
    {
      title: 'Keep your references',
      body: 'On the Library tab, press “Import references” and choose a .bib file from Zotero, Mendeley or another program. InkScope shows every entry before anything changes. Import the same file again later: a citation key that your paper uses never changes.',
    },
    {
      title: 'Cite in your paper',
      body: 'Click the place in the text, then press the button “Cite from your library”, or type \\cite{ and choose from the list. The entry goes into the .bib file of your paper by itself. The Library tab shows every place where a work is cited.',
    },
    {
      title: 'Check the paper before you send it',
      body: 'On the Manuscript tab, open Submission and press “Check the paper”. InkScope makes the ZIP that a journal would get, looks for missing files, old numbers, broken citations and private notes, and makes the PDF from this ZIP alone. Then save exactly this ZIP.',
    },
    {
      title: 'Saved on this computer',
      body: 'Everything is saved by itself in your project folder on this computer. You can copy, back up or move that folder at any time. For one file with a password, use File, Make a locked copy.',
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

/** Reference list of keyboard shortcuts for the worksheet, the library and the paper. */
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
    ['Library: new item', keys('Ctrl+N')],
    ['Library: edit, move to the Trash', 'Enter, Delete'],
    ['Paper: make the PDF again', keys('Ctrl+Enter')],
    ['Paper: bold, italic', `${keys('Ctrl+B')}, ${keys('Ctrl+I')}`],
    ['Paper: find and replace', keys('Ctrl+F')],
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
