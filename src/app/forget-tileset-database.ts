/** The IndexedDB database of the tileset workshop, removed in December 2026. */
const TILESET_DATABASE = 'pixsaur-tileset'

/**
 * Deletes the project the removed tileset workshop left in the browser.
 * Deleting a database that does not exist succeeds, so every start can call
 * it. Remove this in release 1.16.0: three releases after the removal.
 */
export function forgetTilesetDatabase(): void {
  try {
    globalThis.indexedDB?.deleteDatabase(TILESET_DATABASE)
  } catch {
    // An opaque origin or a private mode can refuse IndexedDB with a
    // synchronous throw. It runs before the first render, so a throw would
    // stop the app from starting.
  }
}
