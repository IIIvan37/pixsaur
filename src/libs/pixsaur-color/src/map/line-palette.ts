import type { CandidateMask } from '../metric/find-closest'

/**
 * The palette in force for one scanline, in both the working colorspace
 * (`paletteCS`, what distances are measured in) and RGBA output form
 * (`paletteOut`, what gets written). Deduplicated, never empty.
 */
export interface LinePalette {
  readonly paletteCS: Float32Array[]
  readonly paletteOut: Uint8ClampedArray[]
  /**
   * The colours pixel `x` of the line may take, as a bitmask over
   * `paletteCS` (see `findClosestColorIndex`). Absent: all of them.
   */
  readonly allowedAt?: (x: number) => CandidateMask
}

/**
 * Supplies the palette for scanline `y`.
 *
 * This is the one thing that separates the standard rendering path from raster
 * mode: the standard path passes a constant (`constantPalettes`), raster passes
 * a per-line lookup. Every ditherer asks per scanline, so both paths run the
 * same eleven implementations — before, raster had three hand-copied twins and
 * therefore only four modes.
 */
export type LinePalettes = (y: number) => LinePalette

/** A `LinePalettes` that answers with the same palette on every scanline. */
export function constantPalettes(palette: LinePalette): LinePalettes {
  return () => palette
}
