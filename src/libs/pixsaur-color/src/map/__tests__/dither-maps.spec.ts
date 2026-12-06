import { getDistanceFn } from '../../metric/distance'
import type { Vector } from '../../type'
import { contrastGaps } from '../contrast-strength'
import { cachedDitherMaps } from '../dither-maps'
import { edgeStrengths } from '../edge-strength'
import type { LinePalette, LinePalettes } from '../line-palette'

const WIDTH = 2

/** Two rows of two pixels: a vertical step from grey `top` to grey `bottom`. */
function step(top: number, bottom: number): Float32Array {
  return Float32Array.from([
    ...[top, top, top, top, top, top],
    ...[bottom, bottom, bottom, bottom, bottom, bottom]
  ])
}

/** Two rows of two pixels: grey `left` beside grey `right` on each row. */
function sideBySide(left: number, right: number): Float32Array {
  const row = [left, left, left, right, right, right]
  return Float32Array.from([...row, ...row])
}

const redmean = getDistanceFn('RGB', 'redmean')

function linePalette(
  colours: Vector[],
  allowedAt?: LinePalette['allowedAt']
): LinePalettes {
  const line: LinePalette = {
    paletteCS: colours.map((c) => Float32Array.from(c)),
    paletteOut: colours.map((c) => Uint8ClampedArray.from([...c, 255])),
    allowedAt
  }
  return () => line
}

const greys: Vector[] = [
  [0, 0, 0],
  [128, 128, 128],
  [255, 255, 255]
]

describe('cachedDitherMaps', () => {
  describe('edges', () => {
    it('reuses the last result for the same pixels in a new buffer', () => {
      const maps = cachedDitherMaps()
      const first = maps.edges(step(0, 255), WIDTH)

      expect(maps.edges(step(0, 255), WIDTH)).toBe(first)
    })

    it('computes again for other pixels', () => {
      const maps = cachedDitherMaps()
      maps.edges(step(0, 255), WIDTH)

      expect(maps.edges(step(90, 90), WIDTH)).toEqual(
        edgeStrengths(step(90, 90), WIDTH)
      )
    })

    it('computes again for another horizontal spacing', () => {
      const maps = cachedDitherMaps()
      maps.edges(sideBySide(0, 255), WIDTH, { horizontalSpacing: 1 })

      expect(
        maps.edges(sideBySide(0, 255), WIDTH, { horizontalSpacing: 2 })
      ).toEqual(
        edgeStrengths(sideBySide(0, 255), WIDTH, { horizontalSpacing: 2 })
      )
    })

    it('computes again when the caller wrote into the last buffer', () => {
      const maps = cachedDitherMaps()
      const source = step(0, 255)
      maps.edges(source, WIDTH)
      source.fill(90)

      expect(maps.edges(source, WIDTH)).toEqual(edgeStrengths(source, WIDTH))
    })
  })

  describe('gaps', () => {
    it('reuses the last result for the same pixels and lines', () => {
      const maps = cachedDitherMaps()
      const first = maps.gaps(
        step(0, 255),
        WIDTH,
        2,
        linePalette(greys),
        redmean
      )

      expect(
        maps.gaps(step(0, 255), WIDTH, 2, linePalette(greys), redmean)
      ).toBe(first)
    })

    it('computes again for other pixels', () => {
      const maps = cachedDitherMaps()
      maps.gaps(step(0, 255), WIDTH, 2, linePalette(greys), redmean)

      expect(
        maps.gaps(step(60, 200), WIDTH, 2, linePalette(greys), redmean)
      ).toEqual(
        contrastGaps(step(60, 200), WIDTH, 2, linePalette(greys), redmean)
      )
    })

    it('computes again for other line colours', () => {
      const maps = cachedDitherMaps()
      maps.gaps(step(60, 200), WIDTH, 2, linePalette(greys), redmean)
      const others = linePalette(greys.slice(1))

      expect(maps.gaps(step(60, 200), WIDTH, 2, others, redmean)).toEqual(
        contrastGaps(step(60, 200), WIDTH, 2, others, redmean)
      )
    })

    it('computes again for other allowed colours', () => {
      const maps = cachedDitherMaps()
      maps.gaps(step(60, 200), WIDTH, 2, linePalette(greys), redmean)
      const pairOnly = linePalette(greys, () => 0b011)

      expect(maps.gaps(step(60, 200), WIDTH, 2, pairOnly, redmean)).toEqual(
        contrastGaps(step(60, 200), WIDTH, 2, pairOnly, redmean)
      )
    })

    it('computes again for another distance', () => {
      const maps = cachedDitherMaps()
      maps.gaps(step(60, 200), WIDTH, 2, linePalette(greys), redmean)
      const euclidean = getDistanceFn('RGB', 'euclidean')

      expect(
        maps.gaps(step(60, 200), WIDTH, 2, linePalette(greys), euclidean)
      ).not.toBe(
        maps.gaps(step(60, 200), WIDTH, 2, linePalette(greys), redmean)
      )
    })
  })
})
