import type { BenchScreen } from '@/libs/pixsaur-color/src/map/bench/run-bench'
import { cpcFullPalette } from './cpc-palette'
import { CPC_MODE_CONFIG } from './mode-config'

/**
 * Channels sit on 0, 128 and 255. Neighbours one level apart on a single
 * channel are close (green, the widest, gives at most 4 × 128² = 65 536);
 * any wider gap is far.
 */
const FAR_APART = 65_536

function screen(mode: '0' | '1', inks: number[]): BenchScreen {
  const { width, height, scaleX, scaleY } = CPC_MODE_CONFIG[mode]
  return {
    name: `mode ${mode}`,
    width,
    height,
    scaleX,
    scaleY,
    palette: inks.map((ink) => cpcFullPalette[ink].vector),
    farApart: FAR_APART
  }
}

/** The dithering bench screens: modes 0 and 1, each with a typical palette. */
export const DITHER_BENCH_SCREENS: BenchScreen[] = [
  screen('0', [0, 1, 2, 3, 6, 4, 9, 18, 13, 16, 15, 24, 11, 23, 25, 26]),
  screen('1', [0, 2, 16, 26])
]
