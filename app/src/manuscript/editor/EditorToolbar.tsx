import type { Command } from '@codemirror/view'
import { MenuButton } from '../../shared/controls.tsx'
import { Icon } from '../../shared/Icon.tsx'
import type { IconName } from '../../shared/iconPaths.ts'
import type { PaperFigure } from '../../shared/manuscript/paperEngine.ts'
import { ToolButton } from '../../shared/stage/ToolButton.tsx'
import { keys } from '../../shared/text.ts'
import { useStore } from '../../shared/useStore.ts'
import { EQUATION, figureIn, insertLines, insertShort, insertSign, NUMBERED, POINTS, setLevel, tableIn, toggleStyle, type TextLevel } from './editorCommands.ts'
import { CiteButton } from './CiteButton.tsx'
import { GraphButton, LabelButton, NumberButton, SignButton } from './InsertButtons.tsx'
import type { EditorKind, PaperEditor } from './paperEditor.ts'
import type { PaperFacts } from './paperFacts.ts'

const KINDS: readonly (readonly [EditorKind, string])[] = [['code', 'Code Editor'], ['visual', 'Visual Editor']]
const LEVELS: readonly (readonly [TextLevel, string])[] = [['text', 'Normal text'], ['section', 'Section'], ['subsection', 'Subsection'], ['subsubsection', 'Sub-subsection']]
const SHAPES: readonly (readonly [string, IconName, Command])[] = [
  ['Table', 'table', (view) => insertLines(tableIn(view.state))(view)],
  ['Equation', 'equation', insertLines(EQUATION)],
  ['Bullet list', 'points', insertLines(POINTS)],
  ['Numbered list', 'numbered', insertLines(NUMBERED)],
]

/** The row with the two editors, and how much of the window the text has */
export function EditorSwitch({ editor, hasVisual, alone, wide, onAlone }: { editor: PaperEditor; hasVisual: boolean; alone: boolean; wide: boolean; onAlone: () => void }) {
  const { kind, find } = useStore(editor)
  return (
    <div className="write-bar">
      <div className="write-kinds" role="group" aria-label="Kind of editor">
        {KINDS.map(([id, text]) => {
          const off = id === 'visual' && !hasVisual
          return <button key={id} aria-pressed={id === kind} disabled={off} title={off ? 'This file has only the Code Editor' : undefined} onClick={() => editor.show(id)}>{text}</button>
        })}
      </div>
      <span className="project-space" />
      <ToolButton text={`Find (${keys('Ctrl+F')})`} icon="search" on={find !== null} run={find ? editor.closeFind : () => editor.openFind()} />
      {wide ? <ToolButton text={alone ? 'Show the PDF too' : 'Only the text'} icon="larger" on={alone} run={onAlone} /> : <button className="box" onClick={onAlone}>Show the PDF</button>}
    </div>
  )
}

interface FormatBarProps {
  editor: PaperEditor
  facts: PaperFacts
  figures: PaperFigure[]
  /** The names of the graphs and pages in the project, by their ID */
  titles: ReadonlyMap<string, string>
  /** True for a file that InkScope writes, and for a file that is not LaTeX */
  off: boolean
  onLink: (kind: 'number' | 'graph') => void
  /** How often each key stands in the text */
  cited: ReadonlyMap<string, number>
  /** Cites these items of the library at the cursor. */
  onCite: (items: string[]) => void
}

/** Formats the text and puts things into it. It does the same in both editors. */
export function FormatBar({ editor, facts, figures, titles, off, onLink, cited, onCite }: FormatBarProps) {
  const { level } = useStore(editor)
  const insert = (code: string) => editor.run(insertShort(code))
  const insertGraph = ({ name, figure }: PaperFigure) => editor.run((view) => insertLines(figureIn(view.state, name, titles.get(figure) ?? name))(view))
  return (
    <div className="write-bar write-format" role="toolbar" aria-label="Format and insert">
      <MenuButton className="write-level" title="Kind of text" label="Kind of text" items={LEVELS.map(([id, text]) => ({ text, id, chosen: id === level, off: off || level === null, run: () => editor.run(setLevel(id)) }))}>
        {LEVELS.find(([id]) => id === level)?.[1] ?? 'Normal text'}<Icon name="down" size={14} />
      </MenuButton>
      <button className="tool write-bold" title={`Bold (${keys('Ctrl+B')})`} aria-label="Bold" disabled={off} onClick={() => editor.run(toggleStyle('bold'))}>B</button>
      <button className="tool write-italic" title={`Italic (${keys('Ctrl+I')})`} aria-label="Italic" disabled={off} onClick={() => editor.run(toggleStyle('italic'))}>I</button>
      <span className="project-line" />
      <NumberButton numbers={facts.numbers} off={off} onInsert={insert} onLink={() => onLink('number')} />
      <GraphButton figures={figures} titles={titles} off={off} onInsert={insertGraph} onLink={() => onLink('graph')} />
      {SHAPES.map(([text, icon, command]) => <button key={text} className="tool" title={text} aria-label={text} disabled={off} onClick={() => editor.run(command)}><Icon name={icon} size={17} /></button>)}
      <SignButton off={off} onInsert={(name) => editor.run(insertSign(name))} />
      <span className="project-line" />
      <CiteButton editor={editor} cited={cited} off={off} onCite={onCite} />
      <LabelButton labels={facts.labels} off={off} onInsert={insert} />
    </div>
  )
}
