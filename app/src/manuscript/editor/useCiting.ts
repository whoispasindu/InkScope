import { useApp } from '../../shared/app.ts'
import { askLibrary } from '../../shared/library/libraryEngine.ts'
import { replacePart } from './editorCommands.ts'
import type { Write } from './useWrite.ts'

/** Cites items at the cursor and takes citations away. The editor changes its own text, so its own undo brings it back. */
export function useCiting({ editor, writing: { texts }, citations }: Write) {
  const { attempt, say, library, readLibrary } = useApp()

  /** What changes at the cursor. Null if nothing does. */
  const editHere = (what: { items: string[] } | { remove: string }) => {
    const place = editor.place()
    if (!place) throw new Error('Click in the text first, where the citation goes.')
    return askLibrary('citation_edit', { ...place, text: editor.text, items: [], remove: '', ...what })
  }
  /** The entries go into the .bib file. Answers true if a file changed. */
  const addEntries = async (items: string[]) => {
    await texts.save()
    const { wrote } = await askLibrary('add_entries', { items })
    if (!wrote.length) return false
    await texts.read()
    readLibrary()
    return true
  }
  const apply = async (edit: Promise<{ from: number; to: number; insert: string } | null>) => {
    const before = editor.text
    const change = await edit
    if (!change) return false
    if (editor.text !== before) throw new Error('The text changed in this moment. Please try again.')
    editor.run(replacePart(change))
    return true
  }

  const cite = (items: string[]) =>
    attempt(async () => {
      if (!(await editHere({ items }))) return say('It is already cited at this place.') // Also refuses a place where no citation can be, before a file changes.
      await addEntries(items)
      if (!(await apply(editHere({ items })))) return
      const key = library?.items.find((item) => item.id === items[0])?.key
      say(items.length > 1 ? `${items.length} items are cited here.` : `${key} is cited here.`)
    })
  const remove = (key: string) =>
    attempt(async () => {
      if (!(await apply(editHere({ remove: key })))) return
      say(citations.filter((place) => place.key === key).length > 1 ? `${key} is removed here. Other places keep it.` : `${key} is removed here. It stays in your library.`)
    })
  const addEntry = (item: string) => void attempt(() => addEntries([item]))
  return { cite, remove, addEntry }
}
