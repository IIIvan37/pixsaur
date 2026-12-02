import { describe, expect, it } from 'vitest'
import type { Vector } from '../type'
import { euclideanDistance, weightedRGBDistance } from './distance'
import { findClosestColorIndex, findTwoClosest } from './find-closest'

describe('findClosestColorIndex', () => {
  it('should find the closest color using euclidean distance', () => {
    const color: Vector = [128, 64, 200]
    const palette: Vector[] = [
      [255, 0, 0], // Red
      [0, 255, 0], // Green
      [0, 0, 255], // Blue - closest
      [0, 0, 0] // Black
    ]

    const index = findClosestColorIndex(color, palette, euclideanDistance)
    expect(index).toBe(2) // Blue is closest
  })

  it('should find the closest color using weighted RGB distance', () => {
    const color: Vector = [100, 150, 50]
    const palette: Vector[] = [
      [255, 0, 0], // Red
      [0, 255, 0], // Green - closest (weighted)
      [0, 0, 255] // Blue
    ]

    const index = findClosestColorIndex(color, palette, weightedRGBDistance)
    expect(index).toBe(1) // Green is closest with weighted distance
  })

  it('should return 0 for single-color palette', () => {
    const color: Vector = [128, 64, 200]
    const palette: Vector[] = [[255, 0, 0]]

    const index = findClosestColorIndex(color, palette, euclideanDistance)
    expect(index).toBe(0)
  })

  it('should find exact match when color is in palette', () => {
    const color: Vector = [0, 255, 0]
    const palette: Vector[] = [
      [255, 0, 0],
      [0, 255, 0], // Exact match
      [0, 0, 255]
    ]

    const index = findClosestColorIndex(color, palette, euclideanDistance)
    expect(index).toBe(1)
  })

  it('should work with Float32Array colors', () => {
    const color = new Float32Array([0.5, 0.25, 0.75])
    const palette = [
      new Float32Array([1, 0, 0]),
      new Float32Array([0, 1, 0]),
      new Float32Array([0, 0, 1]) // Closest
    ]

    const index = findClosestColorIndex(color, palette, euclideanDistance)
    expect(index).toBe(2)
  })

  it('should throw error for empty palette', () => {
    const color: Vector = [128, 64, 200]
    const palette: Vector[] = []

    expect(() =>
      findClosestColorIndex(color, palette, euclideanDistance)
    ).toThrow('Palette cannot be empty')
  })

  it('should handle palette with identical colors', () => {
    const color: Vector = [100, 100, 100]
    const palette: Vector[] = [
      [128, 128, 128],
      [128, 128, 128],
      [128, 128, 128]
    ]

    const index = findClosestColorIndex(color, palette, euclideanDistance)
    expect(index).toBe(0) // Returns first match
  })

  it('skips the colours the mask leaves out', () => {
    const palette: Vector[] = [
      [128, 128, 128],
      [0, 0, 255],
      [255, 255, 255]
    ]
    expect(
      findClosestColorIndex([120, 120, 140], palette, euclideanDistance, 0b110)
    ).toBe(1)
  })

  it('skips a masked exact match', () => {
    const palette: Vector[] = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 0, 0]
    ]
    expect(
      findClosestColorIndex([10, 0, 0], palette, euclideanDistance, 0b101)
    ).toBe(2)
  })
})

describe('findTwoClosest', () => {
  const greys: Vector[] = [
    [0, 0, 0],
    [100, 100, 100],
    [160, 160, 160],
    [255, 255, 255]
  ]
  const pairFor = (color: Vector, allowed?: number) => {
    const pair = { best: -1, second: -1 }
    findTwoClosest(color, greys, euclideanDistance, allowed, pair)
    return pair
  }

  it('gives the closest colour then the next one', () => {
    expect(pairFor([120, 120, 120])).toEqual({ best: 1, second: 2 })
  })

  it('keeps the order when the closer colour comes later', () => {
    expect(pairFor([150, 150, 150])).toEqual({ best: 2, second: 1 })
  })

  it('only looks at the allowed colours', () => {
    expect(pairFor([120, 120, 120], 0b1001)).toEqual({ best: 0, second: 3 })
  })

  it('keeps the first of two colours as close as each other', () => {
    const pair = { best: -1, second: -1 }
    findTwoClosest(
      [128, 128, 128],
      [greys[1], greys[1]],
      euclideanDistance,
      undefined,
      pair
    )

    expect(pair).toEqual({ best: 0, second: 1 })
  })

  it('keeps the first of two equally close runners-up', () => {
    const pair = { best: -1, second: -1 }
    const palette = [greys[1], greys[0], greys[0]]
    findTwoClosest([100, 100, 100], palette, euclideanDistance, undefined, pair)

    expect(pair.second).toBe(1)
  })

  it('has no colour at all when the mask allows none', () => {
    expect(pairFor([120, 120, 120], 0)).toEqual({ best: -1, second: -1 })
  })

  it('has no second colour when the mask allows one', () => {
    expect(pairFor([120, 120, 120], 0b0100)).toEqual({ best: 2, second: -1 })
  })
})
