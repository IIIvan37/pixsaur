import type { Vector } from '../../type'
import {
  countDitheredPixels,
  countHueLost,
  countIsolatedPixels,
  nearestColours
} from './metrics'

const BLACK_WHITE: Vector[] = [
  [0, 0, 0],
  [255, 255, 255]
]

const rgba = (...pixels: Vector[]) =>
  new Uint8ClampedArray(pixels.flatMap(([r, g, b]) => [r, g, b, 255]))

describe('countDitheredPixels', () => {
  it('ignores a pixel rendered with the colour nearest to its source', () => {
    const source = rgba([40, 40, 40])
    const output = rgba([0, 0, 0])

    expect(
      countDitheredPixels(nearestColours(source, BLACK_WHITE), output)
    ).toBe(0)
  })

  it('counts a pixel rendered with another colour than the nearest', () => {
    const source = rgba([40, 40, 40], [40, 40, 40])
    const output = rgba([0, 0, 0], [255, 255, 255])

    expect(
      countDitheredPixels(nearestColours(source, BLACK_WHITE), output)
    ).toBe(1)
  })

  it('counts only the pixels the mask keeps', () => {
    const source = rgba([40, 40, 40], [40, 40, 40])
    const output = rgba([255, 255, 255], [255, 255, 255])
    const mask = new Uint8Array([0, 1])

    expect(
      countDitheredPixels(nearestColours(source, BLACK_WHITE), output, mask)
    ).toBe(1)
  })
})

describe('nearestColours', () => {
  it('picks among the two colours of its hue when the hue is kept', () => {
    const blues: Vector[] = [
      [128, 128, 128],
      [0, 128, 255],
      [128, 128, 255]
    ]

    expect(
      nearestColours(rgba([110, 120, 150]), blues, { keepHue: true })
    ).toEqual(rgba([128, 128, 255]))
  })
})

const B: Vector = [0, 0, 0]
const W: Vector = [255, 255, 255]
const FAR = 10_000

describe('countIsolatedPixels', () => {
  it('ignores a pixel that matches a neighbour', () => {
    const output = rgba(B, B)

    expect(countIsolatedPixels(output, 2, 1, FAR)).toBe(0)
  })

  it('counts a pixel far from all four neighbours', () => {
    const output = rgba(B, B, B, B, W, B, B, B, B)

    expect(countIsolatedPixels(output, 3, 3, FAR)).toBe(1)
  })

  it('ignores a pixel whose neighbours sit within the threshold', () => {
    const grey: Vector = [20, 20, 20]
    const output = rgba(B, B, B, B, grey, B, B, B, B)

    expect(countIsolatedPixels(output, 3, 3, FAR)).toBe(0)
  })
})

describe('countHueLost', () => {
  const BLUES: Vector[] = [
    [128, 128, 128],
    [0, 128, 255],
    [128, 128, 255]
  ]
  const GREYISH_BLUE: Vector = [110, 120, 150]

  it('counts a grey drawn where two blues bracket the source', () => {
    expect(countHueLost(rgba(GREYISH_BLUE), rgba([128, 128, 128]), BLUES)).toBe(
      1
    )
  })

  it('ignores a blue drawn there', () => {
    expect(countHueLost(rgba(GREYISH_BLUE), rgba([0, 128, 255]), BLUES)).toBe(0)
  })

  it('ignores a grey drawn where nothing brackets the source', () => {
    expect(
      countHueLost(rgba(GREYISH_BLUE), rgba([128, 128, 128]), BLUES.slice(0, 2))
    ).toBe(0)
  })
})
