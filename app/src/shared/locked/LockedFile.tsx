import { Icon } from '../Icon.tsx'

/** A locked copy on this computer, with its name and a line below it */
export function LockedFile({ name, text }: { name: string; text: string }) {
  return (
    <div className="locked-file">
      <Icon name="lock" size={25} />
      <span><strong>{name}</strong><small>{text}</small></span>
    </div>
  )
}
