import type { Vector } from '../type'
import { srgbToLinear } from './srgb-linear'

/** An OKLab colour [L, a, b]. */
export type Oklab = [number, number, number]

/**
 * sRGB (0-255 per channel) to OKLab [L, a, b], with Björn Ottosson's
 * matrices. L runs from 0 (black) to 1 (white), so a Euclidean distance of
 * 1 separates black from white.
 */
export function srgbToOklab(rgb: Vector): Oklab {
  const r = srgbToLinear(rgb[0] / 255)
  const g = srgbToLinear(rgb[1] / 255)
  const b = srgbToLinear(rgb[2] / 255)

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ]
}

/** Euclidean distance between two OKLab colours: black and white are 1 apart. */
export function oklabGap(p: Oklab, q: Oklab): number {
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}
