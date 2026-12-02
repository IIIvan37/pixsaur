import type { BenchScreen } from '@/libs/pixsaur-color/src/map/bench/run-bench'
import { createQuantizer } from '@/libs/pixsaur-color/src/quant/quantize'
import type { CPCHardware } from '@/libs/types'
import { getPaletteForHardware } from './cpc-palette'
import { CPC_MODE_CONFIG, hasWidePixels } from './mode-config'

/**
 * Squared redmean distance above which two neighbours jar the eye, measured
 * on green (the widest channel, weight 4). Classic: more than one level
 * (128). Plus: more than two levels (2 × 17): one level flags a dithered
 * pixel in five, and the count holds steady from 34 to 64 (4 652 then 4 442
 * pixels on the mode 0 bench), the specks a graphist would see. With the
 * classic threshold no Plus pixel would ever count as isolated.
 */
const FAR_APART: Record<CPCHardware, number> = {
  classic: 4 * 128 ** 2,
  plus: 4 * 34 ** 2
}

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
    farApart: FAR_APART[hardware],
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
