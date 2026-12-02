import { denoiseBilateral } from '../../filter/bilateral'
import {
  DEFAULT_DITHERING_CONFIG,
  type DitheringConfig
} from '../../quant/quantize'
import type { Vector } from '../../type'
import { keepsHue, mapAndDither } from '../map-and-dither'
import { horizontalSpacing } from '../wide-pixels'
import type { BenchImage } from './fixtures'
import {
  countDitheredPixels,
  countHueLost,
  countIsolatedPixels,
  nearestColours
} from './metrics'

/** A target screen: its size and how it picks the palette of an image. */
export interface BenchScreen {
  name: string
  width: number
  height: number
  /** Display size of one pixel, to show it at the screen's aspect. */
  scaleX: number
  scaleY: number
  /** The palette the image is mapped to, chosen from the image. */
  paletteFor: (data: Uint8ClampedArray) => Vector[]
  /** Squared redmean distance above which two neighbours are far apart. */
  farApart: number
  /** Pixels twice as wide as tall, dithered as such. */
  widePixels: boolean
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
  /** Neutral pixels where two colours of the source's hue bracket it. */
  hueLost: number
}

export interface BenchRun {
  image: BenchImage
  screen: BenchScreen
  algorithm: Algorithm
  output: Uint8ClampedArray
  measures: BenchMeasures
}

/** Settings a bench run adds on top of the app's defaults. */
export type BenchSettings = Pick<
  DitheringConfig,
  'keepHue' | 'edgeAttenuation' | 'contrastThreshold'
>

/**
 * One bench image on one screen, through every algorithm, with the app's
 * default settings. `settings` adds the D4 rule, the D2 attenuation or the D3
 * contrast threshold.
 */
export function runBenchImage(
  image: BenchImage,
  screen: BenchScreen,
  settings: BenchSettings = {}
): BenchRun[] {
  const { width, height, farApart } = screen
  // The app's default denoise (D-Q10), wide pixels counted twice as far.
  const source = denoiseBilateral(image.data, width, height, {
    horizontalSpacing: horizontalSpacing(screen.widePixels)
  })
  const palette = screen.paletteFor(source)
  const plainNearest = nearestColours(source, palette)
  // The reference follows the hue rule only where the ditherers do.
  const hueNearest = settings.keepHue
    ? nearestColours(source, palette, { keepHue: true })
    : plainNearest
  return ALGORITHMS.map((algorithm) => {
    const config: DitheringConfig = {
      ...DEFAULT_DITHERING_CONFIG,
      mode: algorithm,
      widePixels: screen.widePixels,
      ...settings
    }
    const output = mapAndDither(source, width, height, palette, config, 'RGB')
    const nearest = keepsHue(config) ? hueNearest : plainNearest
    return {
      image,
      screen,
      algorithm,
      output,
      measures: {
        dithered: countDitheredPixels(nearest, output),
        ditheredOnEdges: countDitheredPixels(nearest, output, image.edges),
        isolated: countIsolatedPixels(output, width, height, farApart),
        hueLost: countHueLost(source, output, palette)
      }
    }
  })
}
