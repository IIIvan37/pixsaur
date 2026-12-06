import { CPC_MODE_CONFIG, hasWidePixels } from './mode-config'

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
