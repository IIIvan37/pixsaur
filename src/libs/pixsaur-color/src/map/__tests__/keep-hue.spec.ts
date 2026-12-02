import { redmeanDistance } from '../../metric/distance'
import { findClosestColorIndex } from '../../metric/find-closest'
import {
  DEFAULT_DITHERING_CONFIG,
  type DitheringConfig
} from '../../quant/quantize'
import type { Vector } from '../../type'
import { findHueBracket, hueKeepingPalettes, isNeutral } from '../keep-hue'
import { constantPalettes } from '../line-palette'
import { mapAndDither } from '../map-and-dither'

// The classic CPC blues, the grey between them, black and white.
const DARK_BLUE: Vector = [0, 0, 128]
const SKY_BLUE: Vector = [0, 128, 255]
const PASTEL_BLUE: Vector = [128, 128, 255]
const GREY: Vector = [128, 128, 128]
const BLACK: Vector = [0, 0, 0]
const WHITE: Vector = [255, 255, 255]
const RED: Vector = [255, 0, 0]

const MID_BLUE: Vector = [95, 125, 185]

describe('isNeutral', () => {
  it('holds for a grey', () => {
    expect(isNeutral(GREY)).toBe(true)
  })

  it('holds for black', () => {
    expect(isNeutral(BLACK)).toBe(true)
  })

  it('holds for a barely tinted colour', () => {
    expect(isNeutral([120, 120, 140])).toBe(true)
  })

  it('fails for a desaturated blue', () => {
    expect(isNeutral(PASTEL_BLUE)).toBe(false)
  })
})

describe('findHueBracket', () => {
  const palette = [BLACK, DARK_BLUE, SKY_BLUE, GREY, PASTEL_BLUE, WHITE]

  it('brackets a mid blue between the two closest blues around it', () => {
    expect(findHueBracket(MID_BLUE, palette, redmeanDistance)).toEqual({
      darker: 2,
      lighter: 4
    })
  })

  it('finds nothing for a neutral pixel', () => {
    expect(findHueBracket(GREY, palette, redmeanDistance)).toBeNull()
  })

  it('finds nothing without a lighter colour of the same hue', () => {
    expect(
      findHueBracket(MID_BLUE, [BLACK, SKY_BLUE, GREY], redmeanDistance)
    ).toBeNull()
  })

  it('finds nothing without a darker colour of the same hue', () => {
    expect(
      findHueBracket(MID_BLUE, [PASTEL_BLUE, GREY, WHITE], redmeanDistance)
    ).toBeNull()
  })

  it('ignores colours of another hue', () => {
    expect(
      findHueBracket(MID_BLUE, [RED, SKY_BLUE, WHITE], redmeanDistance)
    ).toBeNull()
  })

  it('accepts a pixel equal to a palette colour as its own bracket', () => {
    expect(findHueBracket(SKY_BLUE, palette, redmeanDistance)).toEqual({
      darker: 2,
      lighter: 2
    })
  })
})

describe('hueKeepingPalettes', () => {
  // Nearest to the grey, yet bracketed by the two blues.
  const GREYISH_BLUE: Vector = [110, 120, 150]
  // Another hue, a hair closer to that pixel than the pastel blue.
  const TEAL: Vector = [0, 128, 128]

  /** The colour picked for a one-pixel greyish-blue image, moved by `shift`. */
  const closest = (colours: Vector[], shift = 0) => {
    const line = hueKeepingPalettes(
      constantPalettes({
        paletteCS: colours.map((c) => Float32Array.from(c)),
        paletteOut: colours.map((c) => Uint8ClampedArray.from([...c, 255]))
      }),
      Float32Array.from(GREYISH_BLUE),
      1,
      redmeanDistance
    )(0)
    return findClosestColorIndex(
      GREYISH_BLUE.map((v) => v + shift) as Vector,
      line.paletteCS,
      redmeanDistance,
      line.allowedAt?.(0)
    )
  }

  it('keeps only the two blues around the pixel', () => {
    expect(closest([GREY, SKY_BLUE, PASTEL_BLUE, TEAL])).toBe(2)
  })

  it('keeps the grey when no blue lies on the lighter side', () => {
    expect(closest([GREY, SKY_BLUE])).toBe(0)
  })

  it('brackets the source pixel, not the pixel a threshold moved', () => {
    expect(closest([GREY, SKY_BLUE, PASTEL_BLUE], 32)).toBe(2)
  })
})

describe('mapAndDither with keepHue', () => {
  const size = 8
  const flat = (colour: Vector) => {
    const data = new Uint8ClampedArray(size * size * 4)
    for (let i = 0; i < data.length; i += 4) data.set([...colour, 255], i)
    return data
  }
  const greys = (config: Partial<DitheringConfig>) => {
    const out = mapAndDither(
      flat([110, 120, 150]),
      size,
      size,
      [GREY, SKY_BLUE, PASTEL_BLUE],
      { ...DEFAULT_DITHERING_CONFIG, mode: 'bayer4x4', ...config },
      'RGB'
    )
    let count = 0
    for (let i = 0; i < out.length; i += 4) if (out[i + 2] === 128) count++
    return count
  }

  it('dithers a greyish blue with the grey without the rule', () => {
    expect(greys({})).toBeGreaterThan(0)
  })

  it('dithers it with blues only under the rule', () => {
    expect(greys({ keepHue: true })).toBe(0)
  })

  it.each([
    ['none', 1],
    ['bayer4x4', 0]
  ] as const)(
    'ignores the rule without dithering (%s at intensity %s)',
    (mode, intensity) => {
      expect(greys({ keepHue: true, mode, intensity })).toBe(size * size)
    }
  )
})
