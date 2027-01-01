import { useSyncExternalStore } from 'react'
import type { Store } from './store.ts'

const NOTHING = { subscribe: () => () => {}, now: () => null }

/** The newest state of a store. Without a store it is null. */
export function useStore<T>(store: Store<T>): T
export function useStore<T>(store: Store<T> | null): T | null
export function useStore<T>(store: Store<T> | null): T | null {
  const { subscribe, now } = store ?? NOTHING
  return useSyncExternalStore<T | null>(subscribe, now)
}
