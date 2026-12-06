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

/** The inputs past the pixels: how many values, and how to write them. */
interface ExtraKey {
  length: number
  fill(extra: Float64Array): void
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
    extra: ExtraKey,
    ref: unknown,
    compute: () => V
  ): V => {
    const key =
      spareKey?.pixels.length === pixels.length &&
      spareKey.extra.length === extra.length
        ? spareKey
        : {
            pixels: new Float32Array(pixels.length),
            extra: new Float64Array(extra.length)
          }
    key.pixels.set(pixels)
    extra.fill(key.extra)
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
 * Everything `contrastGaps` reads past the pixels: the size, then per line
 * its colour count, its colours, a flag for the masks and, only when the line
 * has `allowedAt`, the mask of each pixel. Writes into `key` when given, and
 * returns the length in all cases, so the shape is described once.
 */
function gapsKey(
  width: number,
  height: number,
  palettes: LinePalettes,
  key?: Float64Array
): number {
  let i = 0
  const put = (value: number) => {
    if (key) key[i] = value
    i++
  }
  put(width)
  put(height)
  for (let y = 0; y < height; y++) {
    const { paletteCS, allowedAt } = palettes(y)
    put(paletteCS.length)
    for (const colour of paletteCS) for (const c of colour) put(c)
    put(allowedAt ? 1 : 0)
    if (allowedAt) {
      // Counting needs no mask: skip one call per pixel.
      if (key) for (let x = 0; x < width; x++) key[i + x] = allowedAt(x)
      i += width
    }
  }
  return i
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
        {
          length: 2,
          fill(extra) {
            extra[0] = width
            extra[1] = options.horizontalSpacing ?? 1
          }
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
        {
          length: gapsKey(width, height, palettes),
          fill: (extra) => gapsKey(width, height, palettes, extra)
        },
        distFn,
        () => contrastGaps(source, width, height, palettes, distFn)
      )
    }
  }
}
