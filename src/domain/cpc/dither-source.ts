/**
 * What the ditherers receive, shared by the standard and raster paths:
 * wide pixels (D-Q6) and the denoise before dithering (D-Q13, D-Q15).
 */

import { denoiseBilateral } from '@/libs/pixsaur-color/src/filter/bilateral'
import type { DitheringConfig } from '@/libs/pixsaur-color/src/quant'
import { hasWidePixels } from './mode-config'

type PixelAspect = { scaleX: number; scaleY: number }

export interface DitherSourceInput {
  /** Image at CPC resolution, about to be dithered. */
  image: ImageData
  dithering: DitheringConfig
  mode: PixelAspect
  /** The « Débruitage avant tramage » switch. */
  denoise: boolean
  /** Exact source colours are pinned (distinct mapping): never smooth them. */
  pinnedColours?: boolean
}

export function isDitheringActive(
  dithering: Pick<DitheringConfig, 'mode' | 'intensity'>
): boolean {
  return dithering.mode !== 'none' && dithering.intensity > 0
}

/** Returns the image to dither and the dithering config to apply. */
export function prepareDitherSource(input: DitherSourceInput): {
  source: ImageData
  dithering: DitheringConfig
} {
  const { image, dithering, mode, denoise, pinnedColours = false } = input
  // « Pixels larges » persists across modes; it applies in mode 0 only.
  const widePixels = hasWidePixels(mode)

  const source =
    denoise && isDitheringActive(dithering) && !pinnedColours
      ? denoiseImage(image, widePixels)
      : image

  return {
    source,
    dithering: {
      ...dithering,
      widePixels: dithering.widePixels === true && widePixels
    }
  }
}

/** A mode-0 neighbour sits twice as far horizontally. */
function denoiseImage(image: ImageData, widePixels: boolean): ImageData {
  const data = denoiseBilateral(image.data, image.width, image.height, {
    horizontalSpacing: widePixels ? 2 : 1
  })
  return new ImageData(data, image.width, image.height)
}
