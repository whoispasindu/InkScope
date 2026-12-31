import { Icon, type IconName } from '../Icon.tsx'

/** A button with only an icon. `on` is for a tool that can be on or off. */
export function ToolButton({ text, icon, on, run }: { text: string; icon: IconName; on?: boolean; run: () => void }) {
  return (
    <button className="tool" title={text} aria-label={text} aria-pressed={on} onClick={run}>
      <Icon name={icon} />
    </button>
  )
}
