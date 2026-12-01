/**
 * Shared dithering modes configuration and utilities
 */

import type { DitheringMode } from '@/libs/pixsaur-color/src'

export type DitheringModeOption = {
  value: DitheringMode
  label: string
}

/**
 * All available dithering modes with their labels
 */
export const ALL_DITHERING_MODES: readonly DitheringModeOption[] = [
  { value: 'floydSteinberg', label: 'Floyd–Steinberg' },
  { value: 'ostromoukhov', label: 'Ostromoukhov' },
  { value: 'blueNoise', label: 'Blue Noise' },
  { value: 'bayer2x2', label: 'Bayer 2x2' },
  { value: 'bayer4x4', label: 'Bayer 4x4' },
  { value: 'bayer8x8', label: 'Bayer 8x8' },
  { value: 'ylioluma1', label: 'Ylioluma 1' },
  { value: 'ylioluma2', label: 'Ylioluma 2' },
  { value: 'atkinson', label: 'Atkinson' },
  { value: 'halftone4x4', label: 'Halftone 4x4' }
] as const

/**
 * Error diffusion modes, which the raster mode picker hides.
 *
 * This is a **product choice, not a technical limit**: since the two dithering
 * entry points were unified, `mapAndDitherWithDynamicPalette` runs all eleven
 * modes against per-line palettes — the residual simply gets quantized against
 * whichever palette the receiving scanline carries. Whether that reads well on
 * a raster image is a rendering judgement; until it is made, the picker keeps
 * offering only the ordered modes.
 */
const ERROR_DIFFUSION_MODES: readonly DitheringMode[] = [
  'floydSteinberg',
  'ostromoukhov',
  'atkinson',
  'ylioluma1',
  'ylioluma2'
] as const

/**
 * Modes NOT implemented for EGX (fall back to Floyd-Steinberg)
 */
const EGX_UNSUPPORTED_MODES: readonly DitheringMode[] = [
  'ylioluma1',
  'ylioluma2',
  'halftone4x4'
] as const

/**
 * Whether the raster mode picker offers this dithering mode
 * (see {@link ERROR_DIFFUSION_MODES} — a product gate, not a capability gate).
 */
export function isRasterCompatibleMode(mode: DitheringMode): boolean {
  return !ERROR_DIFFUSION_MODES.includes(mode)
}

/**
 * Modes the « Pixels larges » setting changes: the Bayer matrices and the
 * error diffusions. The others keep their square-pixel rendering.
 */
const WIDE_PIXEL_MODES: readonly DitheringMode[] = [
  'floydSteinberg',
  'ostromoukhov',
  'atkinson',
  'bayer2x2',
  'bayer4x4',
  'bayer8x8'
] as const

/** Whether the « Pixels larges » setting changes this dithering mode. */
export function isWidePixelMode(mode: DitheringMode | 'none'): boolean {
  return mode !== 'none' && WIDE_PIXEL_MODES.includes(mode)
}

/**
 * Check if a dithering mode is implemented for EGX
 */
export function isEGXCompatibleMode(mode: DitheringMode): boolean {
  return !EGX_UNSUPPORTED_MODES.includes(mode)
}

/**
 * Returns the dithering modes the raster picker offers (ordered modes only —
 * see {@link ERROR_DIFFUSION_MODES}).
 */
export function getRasterCompatibleModes(): readonly DitheringModeOption[] {
  return ALL_DITHERING_MODES.filter(
    (mode) => !ERROR_DIFFUSION_MODES.includes(mode.value)
  )
}

/**
 * Returns dithering modes implemented for EGX mode
 */
export function getEGXCompatibleModes(): readonly DitheringModeOption[] {
  return ALL_DITHERING_MODES.filter(
    (mode) => !EGX_UNSUPPORTED_MODES.includes(mode.value)
  )
}

/**
 * Returns the default intensity for a given dithering mode.
 */
export function getDefaultDitheringIntensity(mode: DitheringMode): number {
  switch (mode) {
    case 'floydSteinberg':
      return 0.5
    case 'ostromoukhov':
      return 0.5
    case 'atkinson':
      return 0.5
    case 'blueNoise':
      return 0.15
    case 'bayer2x2':
      return 0.25
    case 'bayer4x4':
      return 0.25
    case 'bayer8x8':
      return 0.25
    case 'halftone4x4':
      return 0.08
    case 'ylioluma1':
      return 0.16
    case 'ylioluma2':
      return 1
    default:
      return 0.5
  }
}

/**
 * Returns the maximum intensity for a given dithering mode.
 * Some modes work better with lower max values.
 */
export function getMaxDitheringIntensity(mode: DitheringMode | 'none'): number {
  switch (mode) {
    case 'none':
      return 1
    case 'blueNoise':
      return 0.5
    case 'halftone4x4':
      return 0.5
    case 'ylioluma2':
      return 1
    default:
      return 1
  }
}
