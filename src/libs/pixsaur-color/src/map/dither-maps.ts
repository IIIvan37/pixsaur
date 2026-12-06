import type { DistanceFn } from '../metric/distance'
import { contrastGaps } from './contrast-strength'
import { type EdgeStrengthOptions, edgeStrengths } from './edge-strength'
import type { LinePalettes } from './line-palette'

/**
 * Remembers the last result and the key it was computed from. The key is a
 * copy, so a caller that writes into its buffer after the call (a ditherer
 * does) does not get a stale result. `refs` holds the inputs compared by
 * identity, such as a distance function.
 */
function lastCall<V>() {
  let lastKey: Float64Array | undefined
  let lastRefs: readonly unknown[] = []
  let lastValue: V
  return (key: Float64Array, refs: readonly unknown[], compute: () => V): V => {
    if (
      lastKey &&
      sameValues(lastKey, key) &&
      refs.every((ref, i) => ref === lastRefs[i])
    ) {
      return lastValue
    }
    lastValue = compute()
    lastKey = key
    lastRefs = refs
    return lastValue
  }
}

function sameValues(a: Float64Array, b: Float64Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

function edgesKey(
  source: Float32Array,
  width: number,
  horizontalSpacing: number
): Float64Array {
  const key = new Float64Array(source.length + 2)
  key.set(source)
  key[source.length] = width
  key[source.length + 1] = horizontalSpacing
  return key
}

/** Out of a 32-bit mask's range; not NaN, which never equals itself. */
const NO_MASK = 2 ** 32

/**
 * Everything `contrastGaps` reads: the pixels, then per line its colours and
 * the mask `allowedAt` gives each pixel.
 */
function gapsKey(
  source: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes
): Float64Array {
  const values: number[] = [width, height]
  for (let y = 0; y < height; y++) {
    const { paletteCS, allowedAt } = palettes(y)
    values.push(paletteCS.length)
    for (const colour of paletteCS) values.push(...colour)
    for (let x = 0; x < width; x++) values.push(allowedAt?.(x) ?? NO_MASK)
  }
  const key = new Float64Array(source.length + values.length)
  key.set(source)
  key.set(values, source.length)
  return key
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
 * Keeps the last result of each map, so a slider move that only changes the
 * intensity, the contour slider or the threshold skips both passes. Give one
 * instance to one rendering path: two images in turn would empty it.
 */
export function cachedDitherMaps(): DitherMaps {
  const edges = lastCall<Float32Array>()
  const gaps = lastCall<Float32Array>()
  return {
    edges(
      source: Float32Array,
      width: number,
      options: EdgeStrengthOptions = {}
    ): Float32Array {
      return edges(
        edgesKey(source, width, options.horizontalSpacing ?? 1),
        [],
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
      return gaps(gapsKey(source, width, height, palettes), [distFn], () =>
        contrastGaps(source, width, height, palettes, distFn)
      )
    }
  }
}
