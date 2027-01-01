import { Icon } from '../Icon.tsx'
import { SideList } from '../project/SideList.tsx'

/** The parts of the open report, below the project list. A click jumps to one. */
export function ReportOutline({ name, parts, goTo, onPick }: { name: string; parts: readonly { id: string; title: string }[]; goTo: (id: string) => void; onPick: () => void }) {
  return (
    <SideList name={name}>
      {parts.map((part) => (
        <button
          key={part.id}
          className="leaf side-leaf"
          onClick={() => {
            goTo(part.id)
            onPick()
          }}
        >
          <Icon name="next" size={13} />
          <span className="cut">{part.title}</span>
        </button>
      ))}
    </SideList>
  )
}
