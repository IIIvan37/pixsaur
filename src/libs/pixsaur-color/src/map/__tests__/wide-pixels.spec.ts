import type { DitheringConfig } from '../../quant'
import type { Vector } from '../../type'
import { mapAndDither } from '../map-and-dither'
import {
  horizontalSpacing,
  tallBayerMatrix,
  weighHorizontalLess
} from '../wide-pixels'

const blackAndWhite: Vector[] = [
  [0, 0, 0],
  [255, 255, 255]
]

function grayImage(width: number, height: number, level: number) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = level
    data[i + 1] = level
    data[i + 2] = level
    data[i + 3] = 255
  }
  return data
}

/** Red channel of each output pixel: 0 or 255 with a black/white palette. */
function levels(out: Uint8ClampedArray): number[] {
  return Array.from({ length: out.length / 4 }, (_, i) => out[i * 4])
}

function dither(
  width: number,
  height: number,
  level: number,
  config: DitheringConfig
): number[] {
  return levels(
    mapAndDither(
      grayImage(width, height, level),
      width,
      height,
      blackAndWhite,
      {
        useDiffusionCorrection: false,
        useOrderedCorrection: false,
        ...config
      },
      'RGB'
    )
  )
}

describe('tallBayerMatrix', () => {
  it('repeats each row of the square matrix, the repeat taking the upper ranks', () => {
    expect(
      tallBayerMatrix([
        [0, 2],
        [3, 1]
      ])
    ).toEqual([
      [0, 2],
      [4, 6],
      [3, 1],
      [7, 5]
    ])
  })

  it('ranks every cell of a 4 × 8 matrix exactly once', () => {
    const square = [
      [0, 8, 2, 10],
      [12, 4, 14, 6],
      [3, 11, 1, 9],
      [15, 7, 13, 5]
    ]

    const ranks = tallBayerMatrix(square)
      .flat()
      .sort((a, b) => a - b)

    expect(ranks).toEqual(Array.from({ length: 32 }, (_, i) => i))
  })
})

describe('weighHorizontalLess', () => {
  const floydSteinberg = [7 / 16, 3 / 16, 5 / 16, 1 / 16]
  const horizontal = [true, false, false, false]

  it('keeps the total weight', () => {
    const total = weighHorizontalLess(floydSteinberg, horizontal).reduce(
      (sum, w) => sum + w
    )

    expect(total).toBeCloseTo(1)
  })

  it('halves a horizontal weight against a vertical one', () => {
    const [right, , down] = weighHorizontalLess(floydSteinberg, horizontal)

    expect(right / down).toBeCloseTo(7 / 10)
  })
})

describe('mapAndDither with wide pixels', () => {
  it('spreads a Bayer 2×2 threshold over a 2 × 4 cell', () => {
    // At gray 48 only the top rank of 8 turns white; a 2 × 2 cell has none.
    const whites = dither(2, 4, 48, {
      mode: 'bayer2x2',
      intensity: 1,
      widePixels: true
    }).filter((v) => v === 255)

    expect(whites).toHaveLength(1)
  })

  it('passes less Floyd-Steinberg error to the right', () => {
    // Square pixels: 90 + 90 × 7/16 ≈ 129 turns the second pixel white.
    const row = dither(2, 1, 90, {
      mode: 'floydSteinberg',
      intensity: 1,
      widePixels: true
    })

    expect(row).toEqual([0, 0])
  })

  it('passes less Atkinson error to the right', () => {
    // Square pixels: 116 + 116 / 8 ≈ 130 turns the second pixel white.
    const row = dither(2, 1, 116, {
      mode: 'atkinson',
      intensity: 1,
      widePixels: true
    })

    expect(row).toEqual([0, 0])
  })

  it('passes less Ostromoukhov error to the right', () => {
    // Square pixels: at 80 the right coefficient is 2/3, 80 + 53 turns white.
    const row = dither(2, 1, 80, {
      mode: 'ostromoukhov',
      intensity: 1,
      widePixels: true
    })

    expect(row).toEqual([0, 0])
  })
})

describe('horizontalSpacing', () => {
  it.each([
    [true, 2],
    [false, 1],
    [undefined, 1]
  ])('is %s → %s', (widePixels, expected) => {
    expect(horizontalSpacing(widePixels)).toBe(expected)
  })
})
