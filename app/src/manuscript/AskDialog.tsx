import type { ReactNode } from 'react'
import { Dialog } from '../shared/controls.tsx'

/** Asks before a bigger step. */
export function AskDialog({ title, act, onAct, onClose, children }: { title: string; act: string; onAct: () => void; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog title={title} width={500} onClose={onClose}>
      <div className="paper-ask">{children}</div>
      <div className="foot">
        <button className="box big" onClick={onClose}>Cancel</button>
        <button
          className="main big"
          onClick={() => {
            onClose()
            onAct()
          }}
        >
          {act}
        </button>
      </div>
    </Dialog>
  )
}
