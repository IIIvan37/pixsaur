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
  const value = (x: number, y: number, channel: number) => {
    const cx = Math.min(width - 1, Math.max(0, x))
    const cy = Math.min(height - 1, Math.max(0, y))
    return source[(cy * width + cx) * 3 + channel]
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let strongest = 0
      for (let channel = 0; channel < 3; channel++) {
        const gx =
          value(x + 1, y - 1, channel) +
          2 * value(x + 1, y, channel) +
          value(x + 1, y + 1, channel) -
          value(x - 1, y - 1, channel) -
          2 * value(x - 1, y, channel) -
          value(x - 1, y + 1, channel)
        const gy =
          value(x - 1, y + 1, channel) +
          2 * value(x, y + 1, channel) +
          value(x + 1, y + 1, channel) -
          value(x - 1, y - 1, channel) -
          2 * value(x, y - 1, channel) -
          value(x + 1, y - 1, channel)
        strongest = Math.max(strongest, Math.hypot(gx / horizontalSpacing, gy))
      }
      strengths[y * width + x] = Math.min(
        1,
        Math.max(0, (strongest - GRAIN) / (FULL_CONTOUR - GRAIN))
      )
    }
  }
  return strengths
}

/**
 * Share of a diffused error that crosses from pixel `from` to pixel `to`: a
 * contour pixel neither sends nor receives, or it would still be dithered.
 */
export function errorPassing(
  edges: Float32Array | undefined,
  from: number,
  to: number
): number {
  return edges ? 1 - Math.max(edges[from], edges[to]) : 1
}

/** Share of an ordered threshold that pixel `at` keeps. */
export function thresholdKept(
  edges: Float32Array | undefined,
  at: number
): number {
  return edges ? 1 - edges[at] : 1
}
