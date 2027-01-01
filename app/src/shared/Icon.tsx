import type { CSSProperties } from 'react'
import { PATHS, type IconName } from './iconPaths.ts'

export function Icon({ name, size, color }: { name: IconName; size?: number; color?: string }) {
  const style: CSSProperties | undefined = size || color ? { width: size, height: size, color } : undefined
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" style={style}>
      <path d={PATHS[name]} />
    </svg>
  )
}
