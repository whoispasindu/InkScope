import { useEffect, useId, useRef, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { Dialog } from '../shared/controls.tsx'
import { askApp } from '../shared/engine.ts'
import { checkProjectName } from './projectName.ts'

interface ParentFolder {
  id: number
  folder: string
}

function joinFolder(parent: string, name: string): string {
  const separator = parent.includes('\\') ? '\\' : '/'
  const prefix = parent.endsWith(separator) ? parent : `${parent}${separator}`
  return `${prefix}${name.trim() || '…'}`
}

export function NewProjectDialog({ onClose }: { onClose: () => void }) {
  const { setProject, show, chooseFiles, attempt } = useApp()
  const [name, setName] = useState('Untitled project')
  const [parent, setParent] = useState<ParentFolder | null>(null)
  const [creating, setCreating] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const edited = useRef(false)
  const mounted = useRef(true)
  const errorId = useId()

  useEffect(() => {
    mounted.current = true
    inputRef.current?.select()
    let cancelled = false
    void Promise.all([
      attempt(() => askApp('defaultParent')),
      attempt(() => askApp('freeProjectName', 'Untitled project')),
    ]).then(([defaultFolder, freeName]) => {
      if (cancelled) return
      if (defaultFolder) setParent(defaultFolder)
      if (freeName && !edited.current) {
        setName(freeName)
        requestAnimationFrame(() => {
          if (!cancelled && document.activeElement === inputRef.current) inputRef.current?.select()
        })
      }
    })
    return () => {
      cancelled = true
      mounted.current = false
    }
  }, [attempt])

  const nameError = checkProjectName(name)
  const fullPath = parent ? joinFolder(parent.folder, name) : '…'

  const changeParent = async () => {
    const chosen = await attempt(() => askApp('chooseParent'))
    if (mounted.current && chosen) setParent(chosen)
  }

  const submit = async () => {
    if (nameError || !parent || creating) return
    setCreating(true)
    try {
      const created = await attempt(() => askApp('createProject', name.trim(), parent.id))
      if (!mounted.current || !created) return
      setProject(created)
      await chooseFiles()
      if (mounted.current) show('import')
    } finally {
      if (mounted.current) setCreating(false)
    }
  }

  return (
    <Dialog title="New project" width={460} onClose={creating ? undefined : onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <label className="field">
          Name
          <input
            ref={inputRef}
            className="start-input-tall"
            value={name}
            disabled={creating}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? errorId : undefined}
            spellCheck={false}
            onChange={(event) => {
              edited.current = true
              setName(event.target.value)
            }}
          />
        </label>
        {nameError && (
          <p id={errorId} role="alert" className="warning">
            {nameError}
          </p>
        )}
        <div className="field">
          Folder
          <div className="start-folder-row">
            <span className="start-folder-path cut" title={fullPath}>
              {fullPath}
            </span>
            <button type="button" className="box start-input-tall" disabled={creating} onClick={() => void changeParent()}>
              Change
            </button>
          </div>
        </div>
        <p className="start-dialog-note">A project is a normal folder. You can copy it, back it up, or move it to another PC.</p>
        <div className="foot">
          <button type="button" className="box" disabled={creating} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="main" disabled={Boolean(nameError) || !parent || creating}>
            Create and import data
          </button>
        </div>
      </form>
    </Dialog>
  )
}
