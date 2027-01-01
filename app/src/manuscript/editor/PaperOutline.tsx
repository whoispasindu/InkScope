import { Icon } from '../../shared/Icon.tsx'
import { SideList } from '../../shared/project/SideList.tsx'
import type { OutlinePart } from './paperIndex.ts'

const ICONS = { heading: 'next', figure: 'graph', table: 'table' } as const

/** The headings, figures and tables of the paper, below the project list. A click goes to the text. */
export function PaperOutline({ parts, onGo }: { parts: OutlinePart[]; onGo: (part: OutlinePart) => void }) {
  return (
    <SideList name="Outline of the paper">
      {parts.map((part, number) => (
        <button key={number} className="leaf side-leaf" style={{ paddingLeft: 9 + part.depth * 15 }} title={part.title} onClick={() => onGo(part)}>
          <Icon name={ICONS[part.kind]} size={13} />
          <span className="cut">{part.title}</span>
        </button>
      ))}
      {!parts.length && <p className="side-none">A \section in your text appears here.</p>}
    </SideList>
  )
}
