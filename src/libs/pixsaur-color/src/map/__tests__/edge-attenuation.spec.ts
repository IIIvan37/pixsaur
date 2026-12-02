import type { DitheringConfig } from '../../quant'
import type { Vector } from '../../type'
import { mapAndDither, mapAndDitherWithDynamicPalette } from '../map-and-dither'

const blackAndWhite: Vector[] = [
  [0, 0, 0],
  [255, 255, 255]
]

const WIDTH = 8
const HEIGHT = 8

/** Grey 100 on the left half, `right` on the right: one vertical contour. */
function twoFlats(right = 200): Uint8ClampedArray {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4)
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const i = (y * WIDTH + x) * 4
      const level = x < WIDTH / 2 ? 100 : right
      data[i] = level
      data[i + 1] = level
      data[i + 2] = level
      data[i + 3] = 255
    }
  }
  return data
}

/** Red channel of column `x`: 0 or 255 with a black/white palette. */
function column(out: Uint8ClampedArray, x: number): number[] {
  return Array.from({ length: HEIGHT }, (_, y) => out[(y * WIDTH + x) * 4])
}

function configWith(config: Partial<DitheringConfig>): DitheringConfig {
  return {
    mode: 'floydSteinberg',
    intensity: 1,
    useDiffusionCorrection: false,
    useOrderedCorrection: false,
    ...config
  }
}

function dither(config: Partial<DitheringConfig>): Uint8ClampedArray {
  return mapAndDither(
    twoFlats(),
    WIDTH,
    HEIGHT,
    blackAndWhite,
    configWith(config),
    'RGB'
  )
}

const LEFT_OF_CONTOUR = WIDTH / 2 - 1

describe('edge attenuation', () => {
  it.each([
    'floydSteinberg',
    'atkinson',
    'ostromoukhov',
    'blueNoise',
    'bayer2x2',
    'bayer4x4',
    'bayer8x8',
    'halftone4x4',
    'ylioluma1',
    'ylioluma2'
  ] as const)(
    'leaves the contour undithered in %s at full strength',
    (mode) => {
      const out = dither({ mode, edgeAttenuation: 1 })

      expect(column(out, LEFT_OF_CONTOUR)).toEqual(Array(HEIGHT).fill(0))
    }
  )

  it('weakens the contour when wide pixels set the step twice as far', () => {
    // A step of 64: full strength on square pixels, under half on wide ones.
    const out = mapAndDither(
      twoFlats(164),
      WIDTH,
      HEIGHT,
      blackAndWhite,
      configWith({ mode: 'bayer4x4', edgeAttenuation: 1, widePixels: true }),
      'RGB'
    )

    expect(column(out, LEFT_OF_CONTOUR)).toContain(255)
  })

  it('leaves the contour undithered on the raster path too', () => {
    const out = mapAndDitherWithDynamicPalette(
      twoFlats(),
      WIDTH,
      HEIGHT,
      () => blackAndWhite,
      configWith({ mode: 'bayer4x4', edgeAttenuation: 1 }),
      'RGB'
    )

    expect(column(out, LEFT_OF_CONTOUR)).toEqual(Array(HEIGHT).fill(0))
  })
})
