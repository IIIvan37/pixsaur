import type { Vector } from '../../type'
import { mapAndDither, mapAndDitherWithDynamicPalette } from '../map-and-dither'
import {
  blackAndWhite,
  configWith,
  DITHERING_MODES,
  HEIGHT,
  WIDTH
} from './dithering-fixtures'

// OKLab distance between the two colours: about 1 for black and white, about
// 0.2 for the two greys.
const closeGreys: Vector[] = [
  [96, 96, 96],
  [160, 160, 160]
]

/** A flat mid grey: every ditherer mixes the two colours on it. */
function midGrey(): Uint8ClampedArray {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 128
    data[i + 1] = 128
    data[i + 2] = 128
    data[i + 3] = 255
  }
  return data
}

/** Distinct red levels in the output: 1 means undithered. */
function colourCount(out: Uint8ClampedArray): number {
  const reds = new Set<number>()
  for (let i = 0; i < out.length; i += 4) reds.add(out[i])
  return reds.size
}

describe('contrast threshold', () => {
  it.each(DITHERING_MODES)(
    'does not dither between two colours far past the threshold in %s',
    (mode) => {
      const out = mapAndDither(
        midGrey(),
        WIDTH,
        HEIGHT,
        blackAndWhite,
        configWith({ mode, contrastThreshold: 0.5 }),
        'RGB'
      )

      expect(colourCount(out)).toBe(1)
    }
  )

  it('still dithers between two colours under the threshold', () => {
    const out = mapAndDither(
      midGrey(),
      WIDTH,
      HEIGHT,
      closeGreys,
      configWith({ contrastThreshold: 0.5 }),
      'RGB'
    )

    expect(colourCount(out)).toBe(2)
  })

  it('does not dither past the threshold on the raster path either', () => {
    const out = mapAndDitherWithDynamicPalette(
      midGrey(),
      WIDTH,
      HEIGHT,
      () => blackAndWhite,
      configWith({ mode: 'bayer4x4', contrastThreshold: 0.5 }),
      'RGB'
    )

    expect(colourCount(out)).toBe(1)
  })
})
