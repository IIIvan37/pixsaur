import {
  DEFAULT_DITHERING_CONFIG,
  type DitheringConfig
} from '../../quant/quantize'
import type { Vector } from '../../type'
import { mapAndDither } from '../map-and-dither'
import { type BenchImage, benchImages } from './fixtures'
import {
  countDitheredPixels,
  countIsolatedPixels,
  nearestColours
} from './metrics'

/** A target screen: its size and the palette every bench image is mapped to. */
export interface BenchScreen {
  name: string
  width: number
  height: number
  /** Display size of one pixel, to show it at the screen's aspect. */
  scaleX: number
  scaleY: number
  palette: Vector[]
  /** Squared redmean distance above which two neighbours are far apart. */
  farApart: number
}

type Algorithm = DitheringConfig['mode']

// A record, so the compiler flags a dithering mode missing from the bench.
const ALGORITHMS = Object.keys({
  none: true,
  floydSteinberg: true,
  atkinson: true,
  ostromoukhov: true,
  blueNoise: true,
  bayer2x2: true,
  bayer4x4: true,
  bayer8x8: true,
  ylioluma1: true,
  ylioluma2: true,
  halftone4x4: true
} satisfies Record<Algorithm, true>) as Algorithm[]

export interface BenchMeasures {
  /** Pixels moved off their nearest colour, over the whole image. */
  dithered: number
  /** The same count on contour pixels only. */
  ditheredOnEdges: number
  /** Pixels far from every neighbour. */
  isolated: number
}

export interface BenchRun {
  image: BenchImage
  screen: BenchScreen
  algorithm: Algorithm
  output: Uint8ClampedArray
  measures: BenchMeasures
}

/** Every bench image, on every screen, through every algorithm, with the app's default settings. */
export function runDitherBench(screens: BenchScreen[]): BenchRun[] {
  const runs: BenchRun[] = []
  for (const screen of screens) {
    const { width, height, palette, farApart } = screen
    for (const image of benchImages(width, height)) {
      const nearest = nearestColours(image.data, palette)
      for (const algorithm of ALGORITHMS) {
        const output = mapAndDither(
          image.data,
          width,
          height,
          palette,
          { ...DEFAULT_DITHERING_CONFIG, mode: algorithm },
          'RGB'
        )
        runs.push({
          image,
          screen,
          algorithm,
          output,
          measures: {
            dithered: countDitheredPixels(nearest, output),
            ditheredOnEdges: countDitheredPixels(nearest, output, image.edges),
            isolated: countIsolatedPixels(output, width, height, farApart)
          }
        })
      }
    }
  }
  return runs
}
