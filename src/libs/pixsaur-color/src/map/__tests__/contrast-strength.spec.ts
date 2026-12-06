import { getDistanceFn, oklabDistance } from '../../metric/distance'
import type { Vector } from '../../type'
import {
  CONTRAST_RAMP,
  contrastGaps,
  strengthsFromGaps
} from '../contrast-strength'
import type { LinePalette, LinePalettes } from '../line-palette'

const distFn = getDistanceFn('RGB', 'redmean')

function linePalette(
  colours: Vector[],
  allowedAt?: LinePalette['allowedAt']
): LinePalette {
  return {
    paletteCS: colours.map((c) => Float32Array.from(c)),
    paletteOut: colours.map((c) => Uint8ClampedArray.from([...c, 255])),
    allowedAt
  }
}

/** One pixel of grey `level`. */
function greyPixel(level = 128): Float32Array {
  return Float32Array.from([level, level, level])
}

function contrastStrengths(
  bufCS: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes,
  { threshold }: { threshold: number }
): Float32Array {
  return strengthsFromGaps(
    contrastGaps(bufCS, width, height, palettes, distFn),
    threshold
  )
}

function strengthOf(
  palettes: LinePalettes,
  threshold: number,
  bufCS = greyPixel()
): number {
  return contrastStrengths(bufCS, 1, bufCS.length / 3, palettes, {
    threshold
  })[0]
}

const black: Vector = [0, 0, 0]
const white: Vector = [255, 255, 255]
const darkGrey: Vector = [96, 96, 96]
const lightGrey: Vector = [160, 160, 160]

describe('contrast strengths', () => {
  it('is 0 when the two closest colours are under the threshold', () => {
    const palette = linePalette([darkGrey, lightGrey])

    expect(strengthOf(() => palette, 0.5)).toBe(0)
  })

  it('is 1 when they are more than a ramp past the threshold', () => {
    const palette = linePalette([black, white])

    expect(strengthOf(() => palette, 0.5)).toBe(1)
  })

  it('rises in a straight line across the ramp', () => {
    const contrast = oklabDistance(darkGrey, lightGrey)
    const palette = linePalette([darkGrey, lightGrey])

    expect(strengthOf(() => palette, contrast - CONTRAST_RAMP / 2)).toBeCloseTo(
      0.5,
      6
    )
  })

  it('pairs the two closest colours, not the extremes', () => {
    const palette = linePalette([black, darkGrey, lightGrey, white])

    expect(strengthOf(() => palette, 0.5)).toBe(0)
  })

  it('pairs only the colours the line allows the pixel', () => {
    const palette = linePalette(
      [black, darkGrey, lightGrey, white],
      () => 0b1001
    )

    expect(strengthOf(() => palette, 0.5)).toBe(1)
  })

  it('is 0 when the line allows a single colour', () => {
    const palette = linePalette([black, white], () => 0b01)

    expect(strengthOf(() => palette, 0)).toBe(0)
  })

  it('reads the palette of each pixel line', () => {
    const close = linePalette([darkGrey, lightGrey])
    const far = linePalette([black, white])
    const twoLines = Float32Array.from([128, 128, 128, 128, 128, 128])

    const strengths = contrastStrengths(
      twoLines,
      1,
      2,
      (y) => (y === 0 ? close : far),
      { threshold: 0.5 }
    )

    expect(Array.from(strengths)).toEqual([0, 1])
  })
})
