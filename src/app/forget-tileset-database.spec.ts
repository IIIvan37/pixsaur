import { vi } from 'vitest'
import { forgetTilesetDatabase } from './forget-tileset-database'

describe('forgetTilesetDatabase', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('deletes the database of the tileset workshop', () => {
    const deleteDatabase = vi.fn()
    vi.stubGlobal('indexedDB', { deleteDatabase })

    forgetTilesetDatabase()

    expect(deleteDatabase).toHaveBeenCalledWith('pixsaur-tileset')
  })

  it('does nothing where IndexedDB does not exist', () => {
    vi.stubGlobal('indexedDB', undefined)

    expect(() => forgetTilesetDatabase()).not.toThrow()
  })

  it('does not throw where the browser refuses access to IndexedDB', () => {
    const deleteDatabase = vi.fn(() => {
      throw new DOMException('opaque origin', 'SecurityError')
    })
    vi.stubGlobal('indexedDB', { deleteDatabase })

    expect(() => forgetTilesetDatabase()).not.toThrow()
  })
})
