import type { DitheringConfig } from '../../quant'
import type { Vector } from '../../type'
import { cachedDitherMaps, type DitherMaps } from '../dither-maps'
import { mapAndDither, mapAndDitherWithDynamicPalette } from '../map-and-dither'
import {
  blackAndWhite,
  configWith,
  greyImage,
  HEIGHT,
  WIDTH
} from './dithering-fixtures'

/** A horizontal grey ramp with a hard step in the middle. */
function rampWithStep(): Uint8ClampedArray {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4)
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const i = (y * WIDTH + x) * 4
      const level = x * 16 + (x < WIDTH / 2 ? 0 : 100)
      data.fill(level, i, i + 3)
      data[i + 3] = 255
    }
  }
  return data
}

const fourGreys: Vector[] = [
  [0, 0, 0],
  [80, 80, 80],
  [160, 160, 160],
  [255, 255, 255]
]

function dither(
  config: Partial<DitheringConfig>,
  maps?: DitherMaps
): Uint8ClampedArray {
  return mapAndDither(
    rampWithStep(),
    WIDTH,
    HEIGHT,
    fourGreys,
    configWith(config),
    'RGB',
    null,
    maps
  )
}

function ditherPerLine(
  config: Partial<DitheringConfig>,
  maps?: DitherMaps
): Uint8ClampedArray {
  return mapAndDitherWithDynamicPalette(
    rampWithStep(),
    WIDTH,
    HEIGHT,
    (y) => (y < HEIGHT / 2 ? fourGreys : blackAndWhite),
    configWith(config),
    'RGB',
    maps
  )
}

const allContour: DitherMaps = {
  edges: () => new Float32Array(WIDTH * HEIGHT).fill(1),
  gaps: () => new Float32Array(WIDTH * HEIGHT)
}

/** Intensity, contour and threshold moves, as the sliders make them. */
const SLIDER_MOVES: Partial<DitheringConfig>[] = [
  { intensity: 1, edgeAttenuation: 1 },
  { intensity: 1, edgeAttenuation: 0.5 },
  { intensity: 0.5, edgeAttenuation: 0.5 },
  { intensity: 1, edgeAttenuation: 0.5, contrastThreshold: 0.3 },
  { intensity: 0.5, edgeAttenuation: 0.5, contrastThreshold: 0.3 },
  { intensity: 0.5, edgeAttenuation: 1, contrastThreshold: 0.3 },
  { intensity: 0.5, edgeAttenuation: 1, contrastThreshold: 0.1 },
  { intensity: 0.8, edgeAttenuation: 0.2, contrastThreshold: 0.1 }
]

describe('mapAndDither with dither maps', () => {
  it('reads the contours from the maps it is given', () => {
    const out = mapAndDither(
      greyImage(WIDTH, HEIGHT, 128),
      WIDTH,
      HEIGHT,
      blackAndWhite,
      configWith({ edgeAttenuation: 1 }),
      'RGB',
      null,
      allContour
    )

    expect(out).toEqual(
      mapAndDither(
        greyImage(WIDTH, HEIGHT, 128),
        WIDTH,
        HEIGHT,
        blackAndWhite,
        configWith({ mode: 'none' }),
        'RGB'
      )
    )
  })

  it('renders each slider move as without a cache', () => {
    const maps = cachedDitherMaps()
    const cached = SLIDER_MOVES.map((move) => dither(move, maps))

    expect(cached).toEqual(SLIDER_MOVES.map((move) => dither(move)))
  })
})

describe('mapAndDitherWithDynamicPalette with dither maps', () => {
  it('reads the contours from the maps it is given', () => {
    expect(ditherPerLine({ edgeAttenuation: 1 }, allContour)).toEqual(
      ditherPerLine({ mode: 'none' })
    )
  })

  it('renders each slider move as without a cache', () => {
    const maps = cachedDitherMaps()
    const cached = SLIDER_MOVES.map((move) => ditherPerLine(move, maps))

    expect(cached).toEqual(SLIDER_MOVES.map((move) => ditherPerLine(move)))
  })
})
