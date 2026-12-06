import type { DitheringConfig, DitheringMode } from '../../quant'
import type { Vector } from '../../type'
import type { LinePalette } from '../line-palette'

/** The ten modes that dither, all of which read the attenuation map. */
export const DITHERING_MODES = [
  'floydSteinberg',
  'atkinson',
  'ostromoukhov',
  'blueNoise',
  'bayer2x2',
  'bayer4x4',
  'bayer8x8',
  'halftone4x4',
  'ylioluma1',
  'ylioluma2'
] as const satisfies readonly DitheringMode[]

export const WIDTH = 8
export const HEIGHT = 8

export const blackAndWhite: Vector[] = [
  [0, 0, 0],
  [255, 255, 255]
]

/** Full intensity, no correction: only the setting under test shapes the dithering. */
export function configWith(config: Partial<DitheringConfig>): DitheringConfig {
  return {
    mode: 'floydSteinberg',
    intensity: 1,
    useDiffusionCorrection: false,
    useOrderedCorrection: false,
    ...config
  }
}

export function linePalette(
  colours: Vector[],
  allowedAt?: LinePalette['allowedAt']
): LinePalette {
  return {
    paletteCS: colours.map((c) => Float32Array.from(c)),
    paletteOut: colours.map((c) => Uint8ClampedArray.from([...c, 255])),
    allowedAt
  }
}

/** An opaque RGBA image of a single grey level. */
export function greyImage(
  width: number,
  height: number,
  level: number
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4).fill(level)
  for (let i = 3; i < data.length; i += 4) data[i] = 255
  return data
}
