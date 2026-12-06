import { getDistanceFn } from '../../metric/distance'
import type { Vector } from '../../type'
import { contrastGaps } from '../contrast-strength'
import { cachedDitherMaps } from '../dither-maps'
import { edgeStrengths } from '../edge-strength'
import { constantPalettes } from '../line-palette'
import { linePalette } from './dithering-fixtures'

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

    // On this step both spacings give the same contours: compare identity.
    it('computes again for another horizontal spacing', () => {
      const maps = cachedDitherMaps()
      const first = maps.edges(sideBySide(0, 255), WIDTH, {
        horizontalSpacing: 1
      })

      expect(
        maps.edges(sideBySide(0, 255), WIDTH, { horizontalSpacing: 2 })
      ).not.toBe(first)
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
    const greyLines = constantPalettes(linePalette(greys))

    it('reuses the last result for the same pixels and lines', () => {
      const maps = cachedDitherMaps()
      const first = maps.gaps(step(0, 255), WIDTH, 2, greyLines, redmean)

      expect(
        maps.gaps(
          step(0, 255),
          WIDTH,
          2,
          constantPalettes(linePalette(greys)),
          redmean
        )
      ).toBe(first)
    })

    it.each([
      {
        change: 'pixels',
        source: step(0, 255),
        palettes: greyLines,
        distFn: redmean
      },
      {
        change: 'line colours',
        source: step(60, 200),
        palettes: constantPalettes(
          linePalette([
            [0, 0, 0],
            [64, 64, 64],
            [255, 255, 255]
          ])
        ),
        distFn: redmean
      },
      {
        change: 'allowed colours',
        source: step(60, 200),
        palettes: constantPalettes(linePalette(greys, () => 0b011)),
        distFn: redmean
      }
    ])('computes again for other $change', ({ source, palettes, distFn }) => {
      const maps = cachedDitherMaps()
      maps.gaps(step(60, 200), WIDTH, 2, greyLines, redmean)

      expect(maps.gaps(source, WIDTH, 2, palettes, distFn)).toEqual(
        contrastGaps(source, WIDTH, 2, palettes, distFn)
      )
    })

    it('computes again for other masks of the same length', () => {
      const maps = cachedDitherMaps()
      maps.gaps(
        step(60, 200),
        WIDTH,
        2,
        constantPalettes(linePalette(greys, () => 0b110)),
        redmean
      )
      const lowPair = constantPalettes(linePalette(greys, () => 0b011))

      expect(maps.gaps(step(60, 200), WIDTH, 2, lowPair, redmean)).toEqual(
        contrastGaps(step(60, 200), WIDTH, 2, lowPair, redmean)
      )
    })

    // Both calls have one masked line, so their keys have the same length.
    it('computes again when the mask moves to the other line', () => {
      const maps = cachedDitherMaps()
      const masked = linePalette(greys, () => 0b011)
      const open = linePalette(greys)
      maps.gaps(step(60, 200), WIDTH, 2, (y) => (y ? open : masked), redmean)
      const maskBelow = (y: number) => (y ? masked : open)

      expect(maps.gaps(step(60, 200), WIDTH, 2, maskBelow, redmean)).toEqual(
        contrastGaps(step(60, 200), WIDTH, 2, maskBelow, redmean)
      )
    })

    // On greys, redmean and euclidean give the same gaps: compare identity.
    it('computes again for another distance', () => {
      const maps = cachedDitherMaps()
      const euclidean = getDistanceFn('RGB', 'euclidean')

      expect(maps.gaps(step(60, 200), WIDTH, 2, greyLines, euclidean)).not.toBe(
        maps.gaps(step(60, 200), WIDTH, 2, greyLines, redmean)
      )
    })
  })
})
