import { describe, expect, it } from 'vitest'
import { srgbToOklab } from './oklab'

const rounded = (v: readonly number[]) => v.map((c) => Number(c.toFixed(3)))

// Reference values from Björn Ottosson's OKLab definition.
describe('srgbToOklab', () => {
  it('maps black to the origin', () => {
    expect(rounded(srgbToOklab([0, 0, 0]))).toEqual([0, 0, 0])
  })

  it('maps white to L = 1 with no chroma', () => {
    expect(rounded(srgbToOklab([255, 255, 255]))).toEqual([1, 0, 0])
  })

  it('maps pure red', () => {
    expect(rounded(srgbToOklab([255, 0, 0]))).toEqual([0.628, 0.225, 0.126])
  })

  it('maps pure blue', () => {
    expect(rounded(srgbToOklab([0, 0, 255]))).toEqual([0.452, -0.032, -0.312])
  })
})
