/** Neighbourhood half-size: a 5 × 5 window. */
const RADIUS = 2
const SPATIAL_SIGMA = 1
/**
 * Colour spread, per channel. A ±6 grain (neighbours up to 12 apart) keeps
 * most of its weight; a contour 26 apart per channel keeps a fifth.
 */
const RANGE_SIGMA = 25

export interface DenoiseOptions {
  /**
   * On-screen distance between two horizontal neighbours, a vertical step
   * being 1. Pixels twice as wide as tall: 2.
   */
  horizontalSpacing?: number
}

/**
 * Smooths the grain of an RGBA image before dithering. Returns a new buffer;
 * the input is left untouched.
 */
export function denoiseBilateral(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  { horizontalSpacing = 1 }: DenoiseOptions = {}
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      const sum = [0, 0, 0]
      let total = 0
      for (let dy = -RADIUS; dy <= RADIUS; dy++) {
        const ny = y + dy
        if (ny < 0 || ny >= height) continue
        for (let dx = -RADIUS; dx <= RADIUS; dx++) {
          const nx = x + dx
          if (nx < 0 || nx >= width) continue
          const near = (ny * width + nx) * 4
          let colourGap = 0
          for (let c = 0; c < 3; c++) {
            colourGap += (data[near + c] - data[at + c]) ** 2
          }
          const across = dx * horizontalSpacing
          const weight = Math.exp(
            -(across * across + dy * dy) / (2 * SPATIAL_SIGMA * SPATIAL_SIGMA) -
              colourGap / (2 * RANGE_SIGMA * RANGE_SIGMA)
          )
          for (let c = 0; c < 3; c++) sum[c] += data[near + c] * weight
          total += weight
        }
      }
      for (let c = 0; c < 3; c++) out[at + c] = sum[c] / total
      out[at + 3] = data[at + 3]
    }
  }
  return out
}
