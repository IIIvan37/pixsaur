import { describe, expect, it } from 'vitest'
import { getDistanceFn, oklabDistance } from './distance'

describe('oklabDistance', () => {
  it('puts black and white 1 apart', () => {
    expect(oklabDistance([0, 0, 0], [255, 255, 255])).toBeCloseTo(1, 3)
  })

  it('is a plain distance, not its square', () => {
    // L of mid grey 128 is about 0.6: its square would be about 0.36.
    expect(oklabDistance([0, 0, 0], [128, 128, 128])).toBeCloseTo(0.6, 2)
  })
})

describe('getDistanceFn', () => {
  it('offers OKLab for RGB', () => {
    expect(getDistanceFn('RGB', 'oklab')).toBe(oklabDistance)
  })
})
