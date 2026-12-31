/** Folders that the user chose, under numbers for the screen. Number 0 is the normal folder. Paths from a screen are never used. */
export class ChosenFolders {
  #folders = new Map()

  constructor(normal = '') {
    this.#folders.set(0, normal)
  }

  keep(folder) {
    const id = this.#folders.size
    this.#folders.set(id, folder)
    return { id, folder }
  }

  path(id) {
    if (!this.#folders.has(id)) throw new Error('Choose the folder again.')
    return this.#folders.get(id)
  }
}
