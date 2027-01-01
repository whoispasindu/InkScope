import type { ReactNode } from 'react'
import { Icon } from '../Icon.tsx'
import './report.css'

/** What needs attention, above the parts of a report, with the buttons that help */
export function ReportWarning({ text, children }: { text: ReactNode; children?: ReactNode }) {
  return (
    <div className="report-warning" role="status">
      <Icon name="warn" />
      <span>{text}</span>
      {children}
    </div>
  )
}
