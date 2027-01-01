import { useState, type FormEvent } from 'react'
import { Dialog } from '../shared/controls.tsx'

interface NameDialogProps {
  title: string
  initial: string
  button: string
  taken: readonly string[]
  onSave: (name: string) => Promise<boolean>
  onClose: () => void
}

/** Small form dialog for creating or renaming a collection. */
export function NameDialog({ title, initial, button, taken, onSave, onClose }: NameDialogProps) {
  const [name, setName] = useState(initial)
  const [saving, setSaving] = useState(false)
  const clean = name.trim()
  const duplicate = Boolean(clean) && taken.includes(clean)
  const disabled = !clean || duplicate || saving

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (disabled) return
    setSaving(true)
    const ok = await onSave(clean)
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <Dialog title={title} width={440} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => void submit(event)}>
        <label className="field library-name-field">
          Name
          <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="foot">
          <button type="button" className="box" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="main" disabled={disabled}>
            {button}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
