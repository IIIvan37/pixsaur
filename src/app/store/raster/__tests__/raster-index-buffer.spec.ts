import { createStore } from 'jotai'
import type { Vector } from '@/libs/pixsaur-color/src/type'
import { ditherRaster } from '@/raster/application/dither-raster'
import { ditheringAtom } from '../../config/dithering'
import {
  rasterIndexBufferAtom,
  rasterOptimizationResultAtom
} from '../raster-index-buffer'

vi.mock('@/raster/application/dither-raster', () => ({
  ditherRaster: vi.fn(() => new Uint8Array(4))
}))

function storeWithResult() {
  const store = createStore()
  store.set(rasterOptimizationResultAtom, {
    optimizedIndexBuffer: new Uint8Array(4),
    quantizedGlobalPalette: [[0, 0, 0]] as Vector<'RGB'>[],
    rasterChanges: [],
    preprocessedImage: new ImageData(2, 2),
    width: 2,
    height: 2
  })
  return store
}

/** The dither maps each `ditherRaster` call received, in order. */
function mapsPassed() {
  return vi.mocked(ditherRaster).mock.calls.map(([input]) => input.ditherMaps)
}

describe('rasterIndexBufferAtom', () => {
  beforeEach(() => vi.mocked(ditherRaster).mockClear())

  it('keeps the same dither maps from one preview to the next', () => {
    const store = storeWithResult()
    store.set(ditheringAtom, { mode: 'floydSteinberg', intensity: 0.5 })
    store.get(rasterIndexBufferAtom)
    store.set(ditheringAtom, { mode: 'floydSteinberg', intensity: 0.8 })
    store.get(rasterIndexBufferAtom)

    const [first, second] = mapsPassed()
    expect(second).toBe(first ?? 'no dither maps')
  })

  it('gives each store its own dither maps', () => {
    storeWithResult().get(rasterIndexBufferAtom)
    storeWithResult().get(rasterIndexBufferAtom)

    const [first, second] = mapsPassed()
    expect(second).not.toBe(first)
  })
})
