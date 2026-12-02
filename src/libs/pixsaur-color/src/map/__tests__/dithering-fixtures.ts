import type { DitheringConfig, DitheringMode } from '../../quant'
import type { Vector } from '../../type'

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
