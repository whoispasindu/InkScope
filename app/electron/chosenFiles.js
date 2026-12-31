import { randomUUID } from 'node:crypto'
import { stat } from 'node:fs/promises'
import path from 'node:path'

/** Files that the user chose or dropped. A screen gets the ID, name and size of a file, never its path. */
export class ChosenFiles {
  #paths = new Map()

  async add(paths) {
    const added = []
    for (const file of paths) {
      if (typeof file !== 'string' || !path.isAbsolute(file)) continue
      const about = await stat(file).catch(() => null)
      if (!about?.isFile()) continue
      const known = [...this.#paths].find(([, other]) => other === file)
      const id = known?.[0] ?? randomUUID()
      this.#paths.set(id, file)
      added.push({ id, name: path.basename(file), size: about.size })
    }
    return added
  }

  path(id) {
    const file = this.#paths.get(id)
    if (!file) throw new Error('Choose this file again.')
    return file
  }
}
