import type { ReactNode } from 'react'
import { Icon } from '../Icon.tsx'
import type { Sections } from './useSections.ts'
import './report.css'

/** One part of a report. Its title folds it. `id` is where the outline jumps to, and `tools` stand beside the title. */
export function ReportSection({ id, title, sections, tools, children }: { id: string; title: string; sections: Sections; tools?: ReactNode; children: ReactNode }) {
  const open = !sections.folded.has(id)
  return (
    <section className="report-section" data-section={id} aria-label={title}>
      <header>
        <button aria-expanded={open} onClick={() => sections.fold(id)}>
          <Icon name={open ? 'down' : 'next'} size={14} />
          {title}
        </button>
        {tools}
      </header>
      {open && children}
    </section>
  )
}
