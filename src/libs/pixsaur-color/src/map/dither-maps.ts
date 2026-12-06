import type { DistanceFn } from '../metric/distance'
import { contrastGaps } from './contrast-strength'
import { type EdgeStrengthOptions, edgeStrengths } from './edge-strength'
import type { LinePalettes } from './line-palette'

/**
 * A key in two parts: the pixels, copied exactly in their own precision, and
 * the other inputs, which can hold a 32-bit mask and so need doubles.
 */
interface Key {
  pixels: Float32Array
  extra: Float64Array
}

/**
 * Remembers the last result and the key it was computed from. The key is a
 * copy in buffers this memo owns, so a caller that writes into its own buffer
 * after the call (a ditherer does) does not get a stale result. Two keys take
 * turns: a hit or a miss allocates nothing once warm. `ref` is an input
 * compared by identity, such as a distance function.
 */
function memoizeLast<V>() {
  let lastKey: Key | undefined
  let spareKey: Key | undefined
  let lastRef: unknown
  let lastValue: V
  return (
    pixels: Float32Array,
    extraLength: number,
    fillExtra: (extra: Float64Array) => void,
    ref: unknown,
    compute: () => V
  ): V => {
    const key =
      spareKey?.pixels.length === pixels.length &&
      spareKey.extra.length === extraLength
        ? spareKey
        : {
            pixels: new Float32Array(pixels.length),
            extra: new Float64Array(extraLength)
          }
    key.pixels.set(pixels)
    fillExtra(key.extra)
    if (
      lastKey &&
      ref === lastRef &&
      sameValues(lastKey.pixels, key.pixels) &&
      sameValues(lastKey.extra, key.extra)
    ) {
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

function sameValues(
  a: Float32Array | Float64Array,
  b: Float32Array | Float64Array
): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

/**
 * Length of everything `contrastGaps` reads past the pixels: the size, then
 * per line its colour count, its colours, a flag for the masks and, only when
 * the line has `allowedAt`, the mask of each pixel.
 */
function gapsExtraLength(
  width: number,
  height: number,
  palettes: LinePalettes
): number {
  let length = 2
  for (let y = 0; y < height; y++) {
    const { paletteCS, allowedAt } = palettes(y)
    length += 2 + (allowedAt ? width : 0)
    for (const colour of paletteCS) length += colour.length
  }
  return length
}

function fillGapsExtra(
  key: Float64Array,
  width: number,
  height: number,
  palettes: LinePalettes
): void {
  let i = 0
  key[i++] = width
  key[i++] = height
  for (let y = 0; y < height; y++) {
    const { paletteCS, allowedAt } = palettes(y)
    key[i++] = paletteCS.length
    for (const colour of paletteCS) {
      key.set(colour, i)
      i += colour.length
    }
    key[i++] = allowedAt ? 1 : 0
    if (allowedAt) for (let x = 0; x < width; x++) key[i++] = allowedAt(x)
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
        source,
        2,
        (extra) => {
          extra[0] = width
          extra[1] = options.horizontalSpacing ?? 1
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
        source,
        gapsExtraLength(width, height, palettes),
        (extra) => fillGapsExtra(extra, width, height, palettes),
        distFn,
        () => contrastGaps(source, width, height, palettes, distFn)
      )
    }
  }
}
