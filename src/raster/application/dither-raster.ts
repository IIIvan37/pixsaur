/**
 * The raster path's final dithering, with the standard path's wide pixels and
 * denoise (D-Q14). The rasters stay chosen on the image as is.
 */

import { isDitheringActive, prepareDitherSource } from '@/domain/cpc'
import type { DitheringConfig } from '@/libs/pixsaur-color/src'
import type { DitherMaps } from '@/libs/pixsaur-color/src/map/dither-maps'
import { applyDitheringWithRaster } from '@/libs/pixsaur-raster'
import type { RasterOptimizationResult } from './optimize-raster'

export interface DitherRasterInput {
  optimization: Omit<RasterOptimizationResult, 'width' | 'height'>
  /** Raw dithering config (the raster path ignores distinct mapping). */
  dithering: DitheringConfig
  modeConfig: { nColors: number; scaleX: number; scaleY: number }
  denoise: boolean
  /** Contour and contrast maps; a cache keeps them between previews. */
  ditherMaps?: DitherMaps
}

/** Returns the raster index buffer, one ink index per pixel. */
export function ditherRaster(input: DitherRasterInput): Uint8Array {
  const { optimization, dithering, modeConfig, denoise, ditherMaps } = input

  if (!isDitheringActive(dithering)) {
    return optimization.optimizedIndexBuffer
  }

  const prepared = prepareDitherSource({
    image: optimization.preprocessedImage,
    dithering,
    mode: modeConfig,
    denoise
  })

  return applyDitheringWithRaster(
    prepared.source,
    optimization.quantizedGlobalPalette,
    optimization.rasterChanges,
    prepared.dithering,
    modeConfig.nColors,
    ditherMaps
  )
}
