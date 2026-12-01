import { redmeanDistance } from '../../metric/distance'
import type { Vector } from '../../type'

function nearest(colour: Vector, palette: Vector[]): Vector {
  let best = palette[0]
  let bestDistance = Number.POSITIVE_INFINITY
  for (const candidate of palette) {
    const distance = redmeanDistance(colour, candidate)
    if (distance < bestDistance) {
      best = candidate
      bestDistance = distance
    }
  }
  return best
}

/**
 * How many pixels the ditherer moved off the palette colour nearest to their
 * source: the pixels a plain nearest-colour mapping would have drawn otherwise.
 * With a mask, only the pixels it marks non-zero are counted.
 */
export function countDitheredPixels(
  source: Uint8ClampedArray,
  output: Uint8ClampedArray,
  palette: Vector[],
  mask?: Uint8Array
): number {
  let count = 0
  for (let i = 0; i < source.length; i += 4) {
    if (mask && !mask[i / 4]) continue
    const [r, g, b] = nearest(
      [source[i], source[i + 1], source[i + 2]],
      palette
    )
    if (output[i] !== r || output[i + 1] !== g || output[i + 2] !== b) count++
  }
  return count
}

const NEIGHBOURS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1]
] as const

const colourAt = (output: Uint8ClampedArray, at: number): Vector => [
  output[at * 4],
  output[at * 4 + 1],
  output[at * 4 + 2]
]

/**
 * How many pixels stand out from every in-bounds neighbour by more than
 * `threshold`, in squared redmean units: the stray specks a graphist would
 * never draw in a flat area.
 */
export function countIsolatedPixels(
  output: Uint8ClampedArray,
  width: number,
  height: number,
  threshold: number
): number {
  let count = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const colour = colourAt(output, y * width + x)
      const close = NEIGHBOURS.some(([dx, dy]) => {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) return false
        const neighbour = colourAt(output, ny * width + nx)
        return redmeanDistance(colour, neighbour) <= threshold
      })
      if (!close) count++
    }
  }
  return count
}
