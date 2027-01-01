import { useState, type FormEvent } from 'react'
import { Dialog } from '../shared/controls.tsx'

interface ConfirmDialogProps {
  title: string
  text: string
  button: string
  onConfirm: () => Promise<void> | void
  onClose: () => void
}

/** Shared confirmation dialog for deleting a collection or permanently deleting trashed items. */
export function ConfirmDialog({ title, text, button, onConfirm, onClose }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    await onConfirm()
    setBusy(false)
    onClose()
  }

  return (
    <Dialog title={title} width={440} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => void submit(event)}>
        <p className="library-confirm-text">{text}</p>
        <div className="foot">
          <button type="button" className="box" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="main" disabled={busy}>
            {button}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
