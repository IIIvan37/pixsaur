import { type DitherSourceInput, prepareDitherSource } from '@/domain/cpc'
import {
  type DitherMaps,
  uncachedDitherMaps
} from '@/libs/pixsaur-color/src/map/dither-maps'
import type { Vector } from '@/libs/pixsaur-color/src/type'
import { applyDitheringWithRaster } from '@/libs/pixsaur-raster'
import type { RasterChange } from '@/libs/pixsaur-raster/types'
import { createStripedImageData } from '@/test-utils'
import { type DitherRasterInput, ditherRaster } from './dither-raster'

const PALETTE: Vector<'RGB'>[] = [
  [0, 0, 0],
  [96, 96, 96],
  [160, 160, 160],
  [255, 255, 255]
]

const CHANGES: Array<Omit<RasterChange, 'id'>> = [
  { line: 2, inkIndex: 3, color: [255, 0, 0] }
]

const MODE_0 = { nColors: 4, scaleX: 2, scaleY: 1 }
const MODE_1 = { nColors: 4, scaleX: 1, scaleY: 1 }
const BAYER_WIDE = { mode: 'bayer4x4', intensity: 1, widePixels: true } as const

function baseInput(over: Partial<DitherRasterInput> = {}): DitherRasterInput {
  return {
    optimization: {
      optimizedIndexBuffer: new Uint8Array(32),
      quantizedGlobalPalette: PALETTE,
      rasterChanges: CHANGES,
      preprocessedImage: createStripedImageData(8, 4)
    },
    dithering: BAYER_WIDE,
    modeConfig: MODE_1,
    denoise: true,
    ditherMaps: uncachedDitherMaps,
    ...over
  }
}

describe('ditherRaster', () => {
  it('keeps the optimized buffer when dithering is off', () => {
    const input = baseInput({ dithering: { mode: 'none', intensity: 1 } })

    expect(ditherRaster(input)).toBe(input.optimization.optimizedIndexBuffer)
  })

  it.each([
    ['mode 0', MODE_0],
    ['mode 1', MODE_1]
  ])('dithers the prepared source in %s', (_, modeConfig) => {
    const input = baseInput({ modeConfig })
    const sourceInput: DitherSourceInput = {
      image: input.optimization.preprocessedImage,
      dithering: input.dithering,
      mode: modeConfig,
      denoise: true
    }
    const { source, dithering } = prepareDitherSource(sourceInput)

    expect(ditherRaster(input)).toEqual(
      applyDitheringWithRaster(
        source,
        PALETTE,
        CHANGES,
        dithering,
        4,
        uncachedDitherMaps
      )
    )
  })

  it('dithers the image as is with the denoise off', () => {
    const input = baseInput({ denoise: false })
    const image = input.optimization.preprocessedImage
    const dithering = { ...BAYER_WIDE, widePixels: false }

    expect(ditherRaster(input)).toEqual(
      applyDitheringWithRaster(
        image,
        PALETTE,
        CHANGES,
        dithering,
        4,
        uncachedDitherMaps
      )
    )
  })

  it('reads the contours from the dither maps it is given', () => {
    const pixels = baseInput().optimization.preprocessedImage.data.length / 4
    const allContour: DitherMaps = {
      edges: () => new Float32Array(pixels).fill(1),
      gaps: () => new Float32Array(pixels)
    }
    const input = baseInput({
      dithering: { mode: 'floydSteinberg', intensity: 1, edgeAttenuation: 1 },
      denoise: false,
      ditherMaps: allContour
    })
    const image = input.optimization.preprocessedImage
    const none = { mode: 'none', intensity: 1 } as const

    expect(ditherRaster(input)).toEqual(
      applyDitheringWithRaster(
        image,
        PALETTE,
        CHANGES,
        none,
        4,
        uncachedDitherMaps
      )
    )
  })
})
