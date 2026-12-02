import { redmeanDistance } from '../../metric/distance'
import type { Vector } from '../../type'
import { findHueBracket, isNeutral } from '../keep-hue'
import { mapToNearest } from '../map-to-nearest'

/**
 * The source mapped to its nearest palette colours, without dithering (RGBA).
 * With `keepHue`, a pixel bracketed by two colours of its hue may only take
 * one of them, as under the D4 rule: otherwise a pixel the rule moves off a
 * forbidden colour would count as dithered.
 */
export function nearestColours(
  source: Uint8ClampedArray,
  palette: Vector[],
  { keepHue = false }: { keepHue?: boolean } = {}
): Uint8ClampedArray {
  const nearest = new Uint8ClampedArray(source.length)
  for (let i = 0; i < source.length; i += 4) {
    const pixel: Vector = [source[i], source[i + 1], source[i + 2]]
    const bracket = keepHue
      ? findHueBracket(pixel, palette, redmeanDistance)
      : null
    const candidates = bracket
      ? [palette[bracket.darker], palette[bracket.lighter]]
      : palette
    const [r, g, b] = mapToNearest(pixel, candidates, redmeanDistance)
    nearest.set([r, g, b, 255], i)
  }
  return nearest
}

/**
 * How many pixels the ditherer moved off their nearest colour (see
 * `nearestColours`). With a mask, only the pixels it marks non-zero are
 * counted.
 */
export function countDitheredPixels(
  nearest: Uint8ClampedArray,
  output: Uint8ClampedArray,
  mask?: Uint8Array
): number {
  let count = 0
  for (let i = 0; i < nearest.length; i += 4) {
    if (mask && !mask[i / 4]) continue
    if (
      output[i] !== nearest[i] ||
      output[i + 1] !== nearest[i + 1] ||
      output[i + 2] !== nearest[i + 2]
    ) {
      count++
    }
  }
  return count
}

const NEIGHBOURS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1]
] as const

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
  const colour = (at: number): Vector => [
    output[at * 4],
    output[at * 4 + 1],
    output[at * 4 + 2]
  ]
  const sameColour = (a: number, b: number) =>
    output[a * 4] === output[b * 4] &&
    output[a * 4 + 1] === output[b * 4 + 1] &&
    output[a * 4 + 2] === output[b * 4 + 2]
  let count = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x
      let close = false
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
        const other = ny * width + nx
        // Most dithered neighbours share a colour: skip the distance then.
        if (
          sameColour(at, other) ||
          redmeanDistance(colour(at), colour(other)) <= threshold
        ) {
          close = true
          break
        }
      }
      if (!close) count++
    }
  }
  return count
}

/**
 * How many pixels came out neutral (grey, black, white) although two
 * colours of the source pixel's hue bracket it: the hue a graphist keeps
 * (D-Q12).
 */
export function countHueLost(
  source: Uint8ClampedArray,
  output: Uint8ClampedArray,
  palette: Vector[]
): number {
  let count = 0
  for (let i = 0; i < source.length; i += 4) {
    const drawn: Vector = [output[i], output[i + 1], output[i + 2]]
    if (!isNeutral(drawn)) continue
    const pixel: Vector = [source[i], source[i + 1], source[i + 2]]
    if (findHueBracket(pixel, palette, redmeanDistance)) count++
  }
  return count
}
