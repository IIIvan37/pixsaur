/**
 * Dithering Configuration
 *
 * Single responsibility: Dithering and color space settings
 */

import { atom } from 'jotai'
import {
  DEFAULT_DITHERING_CONFIG,
  type DitheringConfig
} from '@/libs/pixsaur-color/src'
import type { ColorSpace } from '@/libs/pixsaur-color/src/type'

// ============================================================================
// CORE ATOMS
// ============================================================================

/**
 * Color space for quantization
 */
export const colorSpaceAtom = atom<ColorSpace>('RGB')

/**
 * Dithering of a new project: wide pixels (D1), applied in mode 0 only,
 * keeps the hue (D4), halves the dithering on edges (D2) and spares pixels
 * whose two closest colours are far apart (D3). The ↺ of the sliders sets
 * these values back.
 */
export const NEW_PROJECT_DITHERING: DitheringConfig = {
  ...DEFAULT_DITHERING_CONFIG,
  widePixels: true,
  keepHue: true,
  edgeAttenuation: 0.5,
  contrastThreshold: 0.3
}

export const ditheringAtom = atom<DitheringConfig>(NEW_PROJECT_DITHERING)

// ============================================================================
// SETTERS
// ============================================================================

/**
 * Partial setter for dithering config
 */
export const setDitheringAtom = atom(
  null,
  (get, set, payload: Partial<DitheringConfig>) => {
    const prev = get(ditheringAtom)
    set(ditheringAtom, { ...prev, ...payload })
  }
)

/**
 * Setter for color space
 */
export const setColorSpaceAtom = atom(
  null,
  (_get, set, payload: ColorSpace) => {
    set(colorSpaceAtom, payload)
  }
)
