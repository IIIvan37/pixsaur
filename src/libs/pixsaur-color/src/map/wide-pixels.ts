/**
 * Dithering for pixels twice as wide as tall (2:1).
 */

/**
 * Weight of a horizontal neighbour relative to a vertical one: with 2:1
 * pixels it sits twice as far on screen. To be tuned at the bench.
 */
const HORIZONTAL_FACTOR = 0.5

/**
 * On-screen distance between two horizontal neighbours, a vertical step
 * being 1: what the denoise and the contour detection measure with.
 */
export function horizontalSpacing(widePixels: boolean | undefined): number {
  return widePixels ? 2 : 1
}

/**
 * Turns an n × n Bayer matrix into an n × 2n one (width × height), which
 * covers a square on screen. Each row is followed by a copy shifted by n²:
 * this is the 2n × 2n screen-space Bayer sampled once per wide pixel, so the
 * dots stay as evenly spread on screen as the square matrix's.
 */
export function tallBayerMatrix(matrix: number[][]): number[][] {
  const cells = matrix.length * matrix.length
  return matrix.flatMap((row) => [row, row.map((rank) => rank + cells)])
}

/**
 * Scales the horizontal neighbours' weights down by {@link HORIZONTAL_FACTOR},
 * then rescales every weight so the total stays the same.
 */
export function weighHorizontalLess(
  weights: readonly number[],
  horizontal: readonly boolean[]
): number[] {
  const scaled = weights.map((w, k) =>
    horizontal[k] ? w * HORIZONTAL_FACTOR : w
  )
  const ratio = sum(weights) / sum(scaled)
  return scaled.map((w) => w * ratio)
}

/**
 * The error-diffusion weights to use: as given for square pixels, weighed by
 * {@link weighHorizontalLess} for wide ones.
 */
export function diffusionWeights(
  weights: number[],
  horizontal: readonly boolean[],
  widePixels: boolean
): number[] {
  return widePixels ? weighHorizontalLess(weights, horizontal) : weights
}

function sum(values: readonly number[]): number {
  return values.reduce((total, v) => total + v, 0)
}
