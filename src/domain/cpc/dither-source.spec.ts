import { denoiseBilateral } from '@/libs/pixsaur-color/src/filter/bilateral'
import { createStripedImageData } from '@/test-utils'
import {
  type DitherSourceInput,
  isDitheringActive,
  prepareDitherSource
} from './dither-source'

const MODE_0 = { scaleX: 2, scaleY: 1 }
const MODE_1 = { scaleX: 1, scaleY: 1 }
const BAYER = { mode: 'bayer4x4', intensity: 1 } as const

function input(over: Partial<DitherSourceInput> = {}): DitherSourceInput {
  return {
    image: createStripedImageData(8, 4),
    dithering: BAYER,
    mode: MODE_1,
    denoise: false,
    ...over
  }
}

describe('isDitheringActive', () => {
  it.each([
    ['bayer4x4', 1, true],
    ['bayer4x4', 0, false],
    ['none', 1, false]
  ] as const)('is %s at intensity %s → %s', (mode, intensity, expected) => {
    expect(isDitheringActive({ mode, intensity })).toBe(expected)
  })
})

describe('prepareDitherSource — wide pixels', () => {
  it.each([
    [true, MODE_0, true],
    [true, MODE_1, false],
    [false, MODE_0, false],
    [undefined, MODE_0, false]
  ])('setting %s on %o → %s', (widePixels, mode, expected) => {
    const { dithering } = prepareDitherSource(
      input({ dithering: { ...BAYER, widePixels }, mode })
    )

    expect(dithering).toEqual({ ...BAYER, widePixels: expected })
  })
})

describe('prepareDitherSource — denoise', () => {
  it('counts a mode-0 neighbour twice as far horizontally', () => {
    const image = createStripedImageData(8, 4)

    const { source } = prepareDitherSource(
      input({ image, denoise: true, mode: MODE_0 })
    )

    expect(source.data).toEqual(
      denoiseBilateral(image.data, 8, 4, { horizontalSpacing: 2 })
    )
  })

  it('uses a square window in mode 1', () => {
    const image = createStripedImageData(8, 4)

    const { source } = prepareDitherSource(input({ image, denoise: true }))

    expect(source.data).toEqual(
      denoiseBilateral(image.data, 8, 4, { horizontalSpacing: 1 })
    )
  })

  it('keeps the image size', () => {
    const { source } = prepareDitherSource(input({ denoise: true }))

    expect([source.width, source.height]).toEqual([8, 4])
  })

  it.each([
    ['the switch off', {}],
    [
      'dithering off',
      { denoise: true, dithering: { mode: 'none', intensity: 1 } }
    ],
    ['pinned source colours', { denoise: true, pinnedColours: true }]
  ] as const)('passes the image as is with %s', (_, over) => {
    const image = createStripedImageData(8, 4)

    const { source } = prepareDitherSource(input({ image, ...over }))

    expect(source).toBe(image)
  })
})
