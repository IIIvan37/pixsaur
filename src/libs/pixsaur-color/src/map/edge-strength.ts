/** Sobel response of a step of 64 between two flats: full contour strength. */
const FULL_CONTOUR = 4 * 64

/**
 * Sobel response of a step of 8: below it, the grain a denoised image keeps
 * (up to about 7 on the bench), which must not thin out a gradient's
 * dithering.
 */
const GRAIN = 4 * 8

export interface EdgeStrengthOptions {
  /**
   * On-screen distance between two horizontal neighbours, a vertical step
   * being 1. Pixels twice as wide as tall: 2.
   */
  horizontalSpacing?: number
}

/**
 * How much each pixel sits on a contour, from 0 (flat or grain) to 1: a 3 × 3
 * Sobel per channel, the strongest channel kept, so a hue contour of equal
 * lightness still counts. Borders repeat their edge pixel.
 *
 * @param source - Packed RGB, 3 values per pixel.
 */
export function edgeStrengths(
  source: Float32Array,
  width: number,
  { horizontalSpacing = 1 }: EdgeStrengthOptions = {}
): Float32Array {
  const height = source.length / 3 / width
  const strengths = new Float32Array(width * height)
  const fullRange = FULL_CONTOUR - GRAIN
  for (let y = 0; y < height; y++) {
    // Borders repeat their edge pixel: clamp the neighbour rows and columns.
    const up = Math.max(0, y - 1) * width * 3
    const row = y * width * 3
    const down = Math.min(height - 1, y + 1) * width * 3
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - 1) * 3
      const centre = x * 3
      const right = Math.min(width - 1, x + 1) * 3
      let strongest = 0
      for (let c = 0; c < 3; c++) {
        const gx =
          (source[up + right + c] +
            2 * source[row + right + c] +
            source[down + right + c] -
            source[up + left + c] -
            2 * source[row + left + c] -
            source[down + left + c]) /
          horizontalSpacing
        const gy =
          source[down + left + c] +
          2 * source[down + centre + c] +
          source[down + right + c] -
          source[up + left + c] -
          2 * source[up + centre + c] -
          source[up + right + c]
        strongest = Math.max(strongest, gx * gx + gy * gy)
      }
      const strength = (Math.sqrt(strongest) - GRAIN) / fullRange
      strengths[y * width + x] = Math.min(1, Math.max(0, strength))
    }
  }
  return strengths
}

/**
 * Share of a diffused error that crosses from pixel `from` to pixel `to`: a
 * fully spared pixel (contour or contrast) neither sends nor receives, or it
 * would still be dithered.
 */
export function errorPassing(
  attenuation: Float32Array | undefined,
  from: number,
  to: number
): number {
  return attenuation ? 1 - Math.max(attenuation[from], attenuation[to]) : 1
}

/** Share of an ordered threshold that pixel `at` keeps. */
export function thresholdKept(
  attenuation: Float32Array | undefined,
  at: number
): number {
  return attenuation ? 1 - attenuation[at] : 1
}
