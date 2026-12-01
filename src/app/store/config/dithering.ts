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
 * Dithering configuration
 */
export const ditheringAtom = atom<DitheringConfig>(DEFAULT_DITHERING_CONFIG)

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
