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
] as const
