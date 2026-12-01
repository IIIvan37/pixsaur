import type { DitheringConfig } from '../../quant/quantize'
import type { Vector } from '../../type'
import { mapAndDither } from '../map-and-dither'
import { type BenchImage, benchImages } from './fixtures'
import { countDitheredPixels, countIsolatedPixels } from './metrics'

/** Apart by more than one 128 step on green (squared redmean). */
const FAR_APART = 65_536

/** CPC hardware levels: every channel is 0, 128 or 255. */
const MODE_0_PALETTE: Vector[] = [
  [0, 0, 0],
  [0, 0, 128],
  [0, 0, 255],
  [128, 0, 0],
  [255, 0, 0],
  [128, 0, 128],
  [0, 128, 0],
  [0, 255, 0],
  [128, 128, 128],
  [255, 128, 128],
  [255, 128, 0],
  [255, 255, 0],
  [0, 128, 255],
  [128, 255, 255],
  [255, 255, 128],
  [255, 255, 255]
]

const MODE_1_PALETTE: Vector[] = [
  [0, 0, 0],
  [0, 0, 255],
  [255, 128, 128],
  [255, 255, 255]
]

const SCREENS = [
  { mode: 0, width: 160, height: 200, palette: MODE_0_PALETTE },
  { mode: 1, width: 320, height: 200, palette: MODE_1_PALETTE }
] as const

export const BENCH_ALGORITHMS: DitheringConfig['mode'][] = [
  'none',
  'floydSteinberg',
  'atkinson',
  'ostromoukhov',
  'blueNoise',
  'bayer2x2',
  'bayer4x4',
  'bayer8x8',
  'ylioluma1',
  'ylioluma2',
  'halftone4x4'
]

export interface BenchRun {
  image: BenchImage
  mode: 0 | 1
  algorithm: DitheringConfig['mode']
  output: Uint8ClampedArray
  /** Pixels moved off their nearest colour, over the whole image. */
  dithered: number
  /** The same count on contour pixels only. */
  ditheredOnEdges: number
  /** Pixels far from every neighbour. */
  isolated: number
}

/** Every bench image, on both screens, through every algorithm, with the app's default settings. */
export function runDitherBench(): BenchRun[] {
  const runs: BenchRun[] = []
  for (const { mode, width, height, palette } of SCREENS) {
    for (const image of benchImages(width, height)) {
      for (const algorithm of BENCH_ALGORITHMS) {
        const output = mapAndDither(
          image.data,
          width,
          height,
          palette,
          {
            mode: algorithm,
            intensity: 0.5,
            useDiffusionCorrection: true,
            useOrderedCorrection: true
          },
          'RGB'
        )
        runs.push({
          image,
          mode,
          algorithm,
          output,
          dithered: countDitheredPixels(image.data, output, palette),
          ditheredOnEdges: countDitheredPixels(
            image.data,
            output,
            palette,
            image.edges
          ),
          isolated: countIsolatedPixels(output, width, height, FAR_APART)
        })
      }
    }
  }
  return runs
}
