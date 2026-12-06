/** The IndexedDB database of the tileset workshop, removed in December 2026. */
const TILESET_DATABASE = 'pixsaur-tileset'

/**
 * Deletes the project the removed tileset workshop left in the browser.
 * Deleting a database that does not exist succeeds, so every start can call
 * it. Remove this once the users have had a few releases to start the app.
 */
export function forgetTilesetDatabase(): void {
  globalThis.indexedDB?.deleteDatabase(TILESET_DATABASE)
}
