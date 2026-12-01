import { denoiseBilateral } from '../../filter/bilateral'
import { redmeanDistance } from '../../metric/distance'
import type { Vector } from '../../type'

/**
 * Synthetic images for the dithering bench. Generated, so the repo carries no
 * binary and no licence question, and each one isolates one hard case.
 */
export interface BenchImage {
  name: string
  width: number
  height: number
  data: Uint8ClampedArray
  /** 1 on both sides of every sharp contour of the clean image. */
  edges: Uint8Array
}

type Painter = (x: number, y: number, width: number, height: number) => Vector

/** Neighbours further apart than this mark a contour (squared redmean). */
const CONTOUR = 2_000

const SKIN: Vector = [232, 178, 152]

function lerp(a: Vector, b: Vector, t: number): Vector {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ]
}

const softGround = (y: number, h: number) =>
  lerp([90, 120, 90], [140, 170, 120], y / (h - 1))

const painters: Record<string, Painter> = {
  // A sky: the case a graphist solves with flat bands, not noise.
  'gradient-vertical': (_x, y, _w, h) =>
    lerp([20, 40, 120], [170, 210, 250], y / (h - 1)),
  'gradient-horizontal': (x, _y, w) =>
    lerp([60, 10, 10], [250, 200, 60], x / (w - 1)),
  // A face: the stray far pixel shows most on a soft flat tone.
  skin: () => SKIN,
  // A curved contour, where a round shape turns ragged.
  disc: (x, y, w, h) => {
    const dx = (x - w * 0.5) / (w * 0.3)
    const dy = (y - h * 0.5) / (h * 0.35)
    if (dx * dx + dy * dy <= 1) return [200, 60, 50]
    return softGround(y, h)
  },
  // Straight contours and fine detail: a bar and thin lines.
  shapes: (x, y, w, h) => {
    if (x > w * 0.6 && x < w * 0.85 && y > h * 0.2 && y < h * 0.8) {
      return [40, 40, 90]
    }
    if (y % 24 === 0 || x % 40 === 0) return [250, 250, 230]
    return softGround(y, h)
  },
  // Diagonal edges: where square ordered patterns turn into stairs.
  diagonal: (x, y, w) => {
    const band = Math.floor((x + y * 2) / (w / 8)) % 2
    return band ? [210, 120, 200] : [70, 50, 110]
  }
}

/** Deterministic noise: a photo is never perfectly flat. */
function noise(seed: number): number {
  const s = Math.sin(seed * 12.9898) * 43758.5453
  return (s - Math.floor(s) - 0.5) * 12
}

export function contourMask(
  clean: Vector[],
  width: number,
  height: number
): Uint8Array {
  const edges = new Uint8Array(width * height)
  const markIfContour = (at: number, other: number) => {
    if (redmeanDistance(clean[at], clean[other]) > CONTOUR) {
      edges[at] = 1
      edges[other] = 1
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x
      if (x + 1 < width) markIfContour(at, at + 1)
      if (y + 1 < height) markIfContour(at, at + width)
    }
  }
  return edges
}

function paint(
  name: string,
  painter: Painter,
  width: number,
  height: number
): BenchImage {
  const clean: Vector[] = []
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x
      const colour = painter(x, y, width, height)
      clean.push(colour)
      const grain = noise(at)
      data[at * 4] = colour[0] + grain
      data[at * 4 + 1] = colour[1] + grain
      data[at * 4 + 2] = colour[2] + grain
      data[at * 4 + 3] = 255
    }
  }
  return {
    name,
    width,
    height,
    // Mirrors the denoise the app gains in D1b (D-Q10).
    data: denoiseBilateral(data, width, height),
    edges: contourMask(clean, width, height)
  }
}

export function benchImages(width: number, height: number): BenchImage[] {
  return Object.entries(painters).map(([name, painter]) =>
    paint(name, painter, width, height)
  )
}
