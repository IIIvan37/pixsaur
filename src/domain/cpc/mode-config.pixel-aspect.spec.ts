import { CPC_MODE_CONFIG, cpcPixelAspect, hasWidePixels } from './mode-config'

describe('cpcPixelAspect', () => {
  it('makes a mode 0 pixel twice as wide as it is tall', () => {
    expect(cpcPixelAspect(0)).toEqual({ x: 2, y: 1 })
  })

  it('makes a mode 1 pixel square', () => {
    expect(cpcPixelAspect(1)).toEqual({ x: 1, y: 1 })
  })

  it('makes a mode 2 pixel twice as tall as it is wide', () => {
    expect(cpcPixelAspect(2)).toEqual({ x: 1, y: 2 })
  })
})

describe('hasWidePixels', () => {
  it('holds in mode 0', () => {
    expect(hasWidePixels(CPC_MODE_CONFIG['0'])).toBe(true)
  })

  it('does not hold in mode 1', () => {
    expect(hasWidePixels(CPC_MODE_CONFIG['1'])).toBe(false)
  })

  it('does not hold in mode 2', () => {
    expect(hasWidePixels(CPC_MODE_CONFIG['2'])).toBe(false)
  })
})
