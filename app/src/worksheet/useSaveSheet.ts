import { useApp } from '../shared/app.ts'
import { saveSheet, type Table } from '../shared/engine.ts'
import { many } from '../shared/text.ts'

/** Saves the sheet as a CSV file, with the rows and the order that are on the screen. */
export function useSaveSheet({ id, name }: Table) {
  const { attempt, say } = useApp()
  return async () => {
    const saved = await attempt(() => saveSheet({ table: id, name }))
    if (!saved) return
    const hidden = saved.hidden ? ` The filter hides ${many(saved.hidden, 'row')}, so ${saved.hidden === 1 ? 'it is' : 'they are'} not in the file.` : ''
    say(`Saved ${many(saved.rows, 'row')} in “${saved.file}”.${hidden}`)
  }
}
