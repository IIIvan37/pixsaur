/**
 * Reopens the session where the user left it, and saves it as they work: read
 * the saved state once on mount, put it back, then write every later change
 * back after a pause.
 *
 * The storage is a parameter, not an import: IndexedDB and `localStorage`
 * exist in the browser, not in the test environment.
 */

import { type Atom, useAtomValue, useSetAtom, type WritableAtom } from 'jotai'
import { useEffect, useRef, useState } from 'react'

/** Debounce window before a changed state is written back to storage. */
const PERSIST_DEBOUNCE_MS = 800

/** Where the state is remembered; either half may answer synchronously. */
export interface PersistenceStorage<T> {
  /** `null` when nothing was ever saved. */
  load: () => Promise<T | null> | T | null
  save: (state: T) => unknown
}

export interface DebouncedPersistence<T> {
  /** What the state looks like right now; `null` when it is empty. */
  capture: Atom<T | null>
  /** Puts a saved state back into the atom space. */
  restore: WritableAtom<any, [T], any>
  storage: PersistenceStorage<T>
}

export function useDebouncedPersistence<T>({
  capture,
  restore,
  storage
}: DebouncedPersistence<T>): void {
  const state = useAtomValue(capture)
  const put = useSetAtom(restore)
  const [hydrated, setHydrated] = useState(false)

  // A new storage is no reason to read again: the load runs once, on mount.
  const storageRef = useRef(storage)
  storageRef.current = storage

  useEffect(() => {
    let cancelled = false
    void Promise.resolve(storageRef.current.load()).then((saved) => {
      if (cancelled) return
      if (saved !== null) put(saved)
      setHydrated(true)
    })
    return () => {
      cancelled = true
    }
  }, [put])

  // Saved on change, debounced. Held back until the restore has run, so the
  // empty state never overwrites what was saved.
  useEffect(() => {
    if (!hydrated || state === null) return
    const handle = setTimeout(() => {
      void storageRef.current.save(state)
    }, PERSIST_DEBOUNCE_MS)
    return () => clearTimeout(handle)
  }, [hydrated, state])
}
