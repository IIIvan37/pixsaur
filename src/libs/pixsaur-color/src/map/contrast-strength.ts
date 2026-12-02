import type { DistanceFn } from '../metric/distance'
import { type ClosestPair, findTwoClosest } from '../metric/find-closest'
import { type Oklab, oklabGap, srgbToOklab } from '../space/oklab'
import type { LinePalette, LinePalettes } from './line-palette'

/**
 * OKLab width of the ramp past the threshold: the strength goes from 0 at
 * the threshold to 1 at threshold + ramp, so no hard frontier shows (D-Q19).
 */
export const CONTRAST_RAMP = 0.2

/**
 * How strongly each pixel must not be dithered because the two colours it
 * would mix are too far apart (D-Q19), from 0 to 1. The pair is the two
 * colours of the pixel's line closest to the source pixel, among those the
 * line allows it; their gap is measured in OKLab. Read `bufCS` before any
 * ditherer writes into it.
 */
export function contrastStrengths(
  bufCS: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes,
  distFn: DistanceFn,
  { threshold }: { threshold: number }
): Float32Array {
  const strengths = new Float32Array(width * height)
  // Keyed by the colours: keep-hue builds a new line object per row.
  const oklabOf = new Map<LinePalette['paletteCS'], Oklab[]>()
  const pixel = new Float32Array(3)
  const pair: ClosestPair = { best: -1, second: -1 }

  for (let y = 0; y < height; y++) {
    const line = palettes(y)
    let oklab = oklabOf.get(line.paletteCS)
    if (!oklab) {
      oklab = line.paletteCS.map((c) => srgbToOklab(c))
      oklabOf.set(line.paletteCS, oklab)
    }
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      pixel[0] = bufCS[i * 3]
      pixel[1] = bufCS[i * 3 + 1]
      pixel[2] = bufCS[i * 3 + 2]
      findTwoClosest(pixel, line.paletteCS, distFn, line.allowedAt?.(x), pair)
      if (pair.second < 0) continue
      const gap = oklabGap(oklab[pair.best], oklab[pair.second])
      strengths[i] = Math.min(1, Math.max(0, (gap - threshold) / CONTRAST_RAMP))
    }
  }
  return strengths
}
