/** Something that changes outside of React. `useStore` shows its newest state. */
export class Store<T> {
  #now: T
  #listeners = new Set<() => void>()

  constructor(first: T) {
    this.#now = first
  }

  readonly now = () => this.#now

  readonly subscribe = (hear: () => void) => {
    this.#listeners.add(hear)
    return () => {
      this.#listeners.delete(hear)
    }
  }

  protected set(changes: Partial<T>) {
    this.#now = { ...this.#now, ...changes }
    for (const hear of this.#listeners) hear()
  }
}
