import type { Vector } from '../../type'
import { contourMask } from './fixtures'

const B: Vector = [0, 0, 0]
const W: Vector = [255, 255, 255]

describe('contourMask', () => {
  it('marks both pixels on either side of a vertical contour', () => {
    expect([...contourMask([B, W], 2, 1)]).toEqual([1, 1])
  })

  it('marks both pixels on either side of a horizontal contour', () => {
    expect([...contourMask([B, W], 1, 2)]).toEqual([1, 1])
  })

  it('leaves a flat area unmarked', () => {
    expect([...contourMask([B, B], 2, 1)]).toEqual([0, 0])
  })
})
