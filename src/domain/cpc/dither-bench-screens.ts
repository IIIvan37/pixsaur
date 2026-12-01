import type { BenchScreen } from '@/libs/pixsaur-color/src/map/bench/run-bench'
import { createQuantizer } from '@/libs/pixsaur-color/src/quant/quantize'
import type { CPCHardware } from '@/libs/types'
import { getPaletteForHardware } from './cpc-palette'
import { CPC_MODE_CONFIG, hasWidePixels } from './mode-config'

/**
 * Two neighbours further apart than one classic level on green (the widest
 * channel: 4 × 128²) jar the eye, on either machine. Plus levels are only 17
 * apart, so a Plus-sized threshold would flag every dithered pixel.
 */
const FAR_APART = 4 * 128 ** 2

/**
 * A screen picks each image's palette the way the app does, so the bench
 * shows what the user would see: the settings of
 * `cpu-processor.ts#quantizePalette` and the default `paletteStrategyAtom`.
 */
function screen(hardware: CPCHardware, mode: '0' | '1'): BenchScreen {
  const { width, height, scaleX, scaleY, nColors } = CPC_MODE_CONFIG[mode]
  const basePalette = getPaletteForHardware(hardware)
  return {
    name: `${hardware} mode ${mode}`,
    width,
    height,
    scaleX,
    scaleY,
    paletteFor: (data) =>
      createQuantizer({
        buf: data,
        basePalette,
        preselected: [],
        quantConfig: {
          distanceMetric: 'euclidean',
          paletteStrategy: 'exhaustive-contrast'
        }
      }).quantize(nColors),
    farApart: FAR_APART,
    widePixels: hasWidePixels({ scaleX, scaleY })
  }
}

/** The dithering bench screens: modes 0 and 1, on the classic CPC and the Plus. */
export const DITHER_BENCH_SCREENS: BenchScreen[] = [
  screen('classic', '0'),
  screen('classic', '1'),
  screen('plus', '0'),
  screen('plus', '1')
]
