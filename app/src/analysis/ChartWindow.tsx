import type { ReactNode } from 'react'
import { Icon } from '../shared/Icon.tsx'
import { useReport } from './report.ts'

const showIt = (window: HTMLDivElement | null) => window?.scrollIntoView({ block: 'nearest' })

/** The frame of a small window beside a place in a graph. `left` and `top` go from 0 to 1. */
export function ChartWindow({ name, title, left, top, children }: { name: string; title: string; left: number; top: number; children: ReactNode }) {
  const { pickPoint } = useReport()
  return (
    <div ref={showIt} className="chart-point" role="group" aria-label={name} style={{ left: `${left * 100}%`, top: `${top * 100}%`, transform: `translate(${left > 0.74 ? '-100%' : left < 0.21 ? '0' : '-50%'}, 12px)` }}>
      <header>
        <strong className="cut">{title}</strong>
        <button className="tool" title="Close" aria-label="Close" onClick={() => pickPoint(null)}><Icon name="close" size={14} /></button>
      </header>
      {children}
    </div>
  )
}
