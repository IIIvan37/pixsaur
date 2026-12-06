import type { DistanceFn } from '../metric/distance'
import { contrastGaps } from './contrast-strength'
import { type EdgeStrengthOptions, edgeStrengths } from './edge-strength'
import type { LinePalettes } from './line-palette'

/**
 * Remembers the last result and the key it was computed from. `fill` writes
 * the key into a buffer this memo owns, so a caller that writes into its own
 * buffer after the call (a ditherer does) does not get a stale result. Two
 * key buffers take turns: a hit or a miss allocates nothing once warm. `ref`
 * is an input compared by identity, such as a distance function.
 */
function memoizeLast<V>() {
  let lastKey: Float64Array | undefined
  let spareKey: Float64Array | undefined
  let lastRef: unknown
  let lastValue: V
  return (
    length: number,
    fill: (key: Float64Array) => void,
    ref: unknown,
    compute: () => V
  ): V => {
    const key =
      spareKey?.length === length ? spareKey : new Float64Array(length)
    fill(key)
    if (lastKey && ref === lastRef && sameValues(lastKey, key)) {
      spareKey = key
      return lastValue
    }
    lastValue = compute()
    spareKey = lastKey
    lastKey = key
    lastRef = ref
    return lastValue
  }
}

function sameValues(a: Float64Array, b: Float64Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

/**
 * Out of a 32-bit mask's range, so it never equals a real mask. Not NaN,
 * which never equals itself, and not -1, which is `ALL_COLORS`.
 */
const NO_MASK = 2 ** 32

/**
 * Length of everything `contrastGaps` reads past the pixels: the size, then
 * per line its colour count, its colours and the mask of each pixel.
 */
function gapsExtraLength(
  width: number,
  height: number,
  palettes: LinePalettes
): number {
  let length = 2
  for (let y = 0; y < height; y++) {
    length += 1 + width
    for (const colour of palettes(y).paletteCS) length += colour.length
  }
  return length
}

function fillGapsExtra(
  key: Float64Array,
  offset: number,
  width: number,
  height: number,
  palettes: LinePalettes
): void {
  let i = offset
  key[i++] = width
  key[i++] = height
  for (let y = 0; y < height; y++) {
    const { paletteCS, allowedAt } = palettes(y)
    key[i++] = paletteCS.length
    for (const colour of paletteCS) {
      key.set(colour, i)
      i += colour.length
    }
    for (let x = 0; x < width; x++) key[i++] = allowedAt?.(x) ?? NO_MASK
  }
}

/**
 * The per-pixel maps the dithering attenuation reads (D2 contours, D3 gaps).
 * Both are costly and independent of the intensity, the contour slider and
 * the contrast threshold. The arrays they return are read-only: a cache may
 * hand the same array out again.
 */
export interface DitherMaps {
  edges(
    source: Float32Array,
    width: number,
    options?: EdgeStrengthOptions
  ): Float32Array
  gaps(
    source: Float32Array,
    width: number,
    height: number,
    palettes: LinePalettes,
    distFn: DistanceFn
  ): Float32Array
}

/** Computes both maps on every call. */
export const uncachedDitherMaps: DitherMaps = {
  edges: edgeStrengths,
  gaps: contrastGaps
}

/**
 * Keeps the last result of each map. Give one instance to one rendering
 * path: two images in turn would empty it.
 */
export function cachedDitherMaps(): DitherMaps {
  const edges = memoizeLast<Float32Array>()
  const gaps = memoizeLast<Float32Array>()
  return {
    edges(
      source: Float32Array,
      width: number,
      options: EdgeStrengthOptions = {}
    ): Float32Array {
      return edges(
        source.length + 2,
        (key) => {
          key.set(source)
          key[source.length] = width
          key[source.length + 1] = options.horizontalSpacing ?? 1
        },
        undefined,
        () => edgeStrengths(source, width, options)
      )
    },
    gaps(
      source: Float32Array,
      width: number,
      height: number,
      palettes: LinePalettes,
      distFn: DistanceFn
    ): Float32Array {
      return gaps(
        source.length + gapsExtraLength(width, height, palettes),
        (key) => {
          key.set(source)
          fillGapsExtra(key, source.length, width, height, palettes)
        },
        distFn,
        () => contrastGaps(source, width, height, palettes, distFn)
      )
    }
  }
}
