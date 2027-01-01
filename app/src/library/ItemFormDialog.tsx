import { useEffect, useState, type FormEvent } from 'react'
import { useApp } from '../shared/app.ts'
import { Dialog, Select } from '../shared/controls.tsx'
import { askLibrary, type ItemCheck, type ItemForm, type LibraryItem, type ReferenceKind } from '../shared/library/libraryEngine.ts'
import { REFERENCE_KINDS } from '../shared/library/referenceKinds.ts'
import { many } from '../shared/text.ts'
import { useAnswer } from '../shared/useAnswer.ts'

const EMPTY_FORM: ItemForm = {
  kind: 'article',
  title: '',
  authors: '',
  place: '',
  year: '',
  volume: '',
  number: '',
  pages: '',
  doi: '',
  key: '',
  abstract: '',
}

type TextFieldKey = Exclude<keyof ItemForm, 'kind' | 'abstract'>

const FIELDS: readonly (readonly [TextFieldKey, string, string])[] = [
  ['title', 'Title', '1 1 100%'],
  ['authors', 'Authors', '1 1 100%'],
  ['place', '', '3 1 260px'],
  ['year', 'Year', '1 1 90px'],
  ['volume', 'Volume', '1 1 110px'],
  ['number', 'Issue', '1 1 110px'],
  ['pages', 'Pages', '1 1 110px'],
  ['doi', 'DOI', '2 1 230px'],
  ['key', 'Citation key', '1 1 190px'],
]

const KIND_OPTIONS: readonly (readonly [ReferenceKind, string])[] = (Object.keys(REFERENCE_KINDS) as ReferenceKind[]).map((id) => [
  id,
  REFERENCE_KINDS[id].name,
])

interface ItemFormDialogProps {
  editItem: LibraryItem | null
  initialForm?: Partial<ItemForm>
  collectionId: string
  onSaved: (itemId: string, key: string, edited: boolean, wrote: readonly string[]) => void
  onClose: () => void
}

/** Dialog for adding a new reference or editing an existing one, with live validation and refs.bib preview. */
export function ItemFormDialog({ editItem, initialForm, collectionId, onSaved, onClose }: ItemFormDialogProps) {
  const needsLoad = Boolean(editItem && !initialForm)
  const { value, problem } = useAnswer(needsLoad && editItem ? editItem.id : '', async (signal) => {
    if (!needsLoad || !editItem) return null
    return askLibrary('library_item', { item: editItem.id }, signal)
  })

  if (needsLoad && editItem) {
    const ready = value && value.id === editItem.id ? value.form : null
    if (!ready) {
      return (
        <Dialog title={`Edit ${editItem.key}`} width={690} onClose={onClose}>
          <p className="dialog-text">{problem || 'Reading…'}</p>
          <div className="foot">
            <button type="button" className="box" onClick={onClose}>
              Cancel
            </button>
          </div>
        </Dialog>
      )
    }
    return (
      <ItemFormBody
        key={editItem.id}
        editItem={editItem}
        startForm={ready}
        collectionId=""
        onSaved={onSaved}
        onClose={onClose}
      />
    )
  }

  const startForm: ItemForm = { ...EMPTY_FORM, ...initialForm }
  return (
    <ItemFormBody
      key={editItem?.id ?? 'new'}
      editItem={editItem}
      startForm={startForm}
      collectionId={editItem ? '' : collectionId}
      onSaved={onSaved}
      onClose={onClose}
    />
  )
}

interface ItemFormBodyProps {
  editItem: LibraryItem | null
  startForm: ItemForm
  collectionId: string
  onSaved: (itemId: string, key: string, edited: boolean, wrote: readonly string[]) => void
  onClose: () => void
}

function ItemFormBody({ editItem, startForm, collectionId, onSaved, onClose }: ItemFormBodyProps) {
  const { attempt, changeLibrary } = useApp()
  const [form, setForm] = useState<ItemForm>(startForm)
  const [checkedForm, setCheckedForm] = useState<ItemForm>(startForm)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [submitCheck, setSubmitCheck] = useState<ItemCheck | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setCheckedForm(form), 250)
    return () => window.clearTimeout(timer)
  }, [form])

  const itemId = editItem?.id ?? ''
  const checkKey = JSON.stringify([itemId, checkedForm])
  const { value: liveCheck } = useAnswer(checkKey, (signal) =>
    askLibrary('check_item', { item: itemId, form: checkedForm }, signal),
  )

  const check = submitCheck ?? liveCheck
  const wrong = check?.wrong ?? {}
  const kindInfo = REFERENCE_KINDS[form.kind]

  const update = <K extends keyof ItemForm>(field: K, value: ItemForm[K]) => {
    setForm((now) => ({ ...now, [field]: value }))
    setSubmitCheck(null)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    const latest = await attempt(() => askLibrary('check_item', { item: itemId, form }))
    if (!latest) {
      setSaving(false)
      return
    }
    if (Object.keys(latest.wrong).length > 0) {
      setSubmitCheck(latest)
      setTried(true)
      setSaving(false)
      return
    }
    const answer = await changeLibrary('save_item', { item: itemId, form, collection: collectionId })
    setSaving(false)
    if (!answer) return
    onSaved(answer.item, answer.key, Boolean(editItem), answer.wrote)
    onClose()
  }

  const uses = check?.uses ?? 0

  return (
    <Dialog title={editItem ? `Edit ${editItem.key}` : 'New item'} width={690} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => void submit(event)}>
        <div className="library-form-scroll">
          <div className="library-form-fields">
            <label className="field library-form-kind">
              Kind of item
              <Select value={form.kind} options={KIND_OPTIONS} onChange={(kind) => update('kind', kind)} />
            </label>
            {FIELDS.filter(([field]) => !kindInfo.without.includes(field) || (tried && wrong[field])).map(([field, label, flex]) => {
              const showError = tried || field === 'key' || field === 'year'
              const bad = showError ? (wrong[field] ?? '') : ''
              const locked = field === 'key' && uses > 0
              const placeholder = field === 'key' && !editItem && !form.key ? (check?.key ?? '') : undefined
              const note =
                bad ||
                (locked
                  ? `Locked. Your paper uses it in ${many(uses, 'place')}.`
                  : field === 'authors'
                    ? 'Put a semicolon between two authors.'
                    : field === 'key'
                      ? !editItem && !form.key
                        ? 'Made from the author and the year. You can change it.'
                        : 'You can change it until you cite this item.'
                      : '')
              return (
                <label key={field} className="field" style={{ flex }}>
                  {label || kindInfo.place}
                  <input
                    className={field === 'key' ? (bad ? 'library-mono-input bad' : 'library-mono-input') : bad ? 'bad' : undefined}
                    value={form[field]}
                    placeholder={placeholder}
                    disabled={locked}
                    aria-invalid={Boolean(bad) || undefined}
                    maxLength={field === 'authors' ? 5000 : 400}
                    spellCheck={field === 'key' || field === 'doi' ? false : undefined}
                    onChange={(event) => update(field, event.target.value)}
                  />
                  {note && <span className={bad ? 'library-field-note bad' : 'library-field-note'}>{note}</span>}
                </label>
              )
            })}
            <label className="field library-form-full">
              Abstract
              <textarea
                className="library-textarea"
                rows={3}
                value={form.abstract}
                onChange={(event) => update('abstract', event.target.value)}
              />
            </label>
          </div>

          {check && check.lines.length > 0 && (
            <div className="library-diff-box">
              <div className="library-diff-head">
                <strong>This also changes {check.file || 'refs.bib'}</strong>
                <span className="library-muted">
                  Your paper uses this item, so its entry changes too. All other text in the file stays the same.
                </span>
              </div>
              <div className="library-diff-lines">
                {check.lines.map((line, index) => (
                  <div key={`${index}-${line.sign}`} className={line.sign === '+' ? 'library-diff-line plus' : 'library-diff-line minus'}>
                    {line.sign} {line.text}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="foot">
          <button type="button" className="box" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="main" disabled={saving}>
            {editItem ? 'Save changes' : 'Add to the library'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
