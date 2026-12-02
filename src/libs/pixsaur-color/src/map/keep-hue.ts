import type { DistanceFn } from '../metric/distance'
import { ALL_COLORS } from '../metric/find-closest'
import type { Vector } from '../type'
import {
  calculateHue,
  calculateHueDistance,
  calculateSaturation
} from '../utils/hsv'
import { luminance } from '../utils/luminance'
import type { LinePalette, LinePalettes } from './line-palette'

/** HSV saturation below which a colour reads as grey, black or white. */
const NEUTRAL_SATURATION = 0.2

/** Widest hue gap, in degrees, between a pixel and a colour of its hue. */
const SAME_HUE_DEGREES = 30

/** A colour a graphist would not dither a saturated colour with. */
export function isNeutral(colour: Vector): boolean {
  return calculateSaturation(colour) < NEUTRAL_SATURATION
}

/** Palette indices of the two colours of the pixel's hue around it. */
export interface HueBracket {
  darker: number
  lighter: number
}

/** What the bracket search needs of each colour, computed once per palette. */
interface PaletteHues {
  /** Palette indices of the colours that are not neutral. */
  readonly indices: number[]
  readonly hues: number[]
  readonly levels: number[]
}

function paletteHues(palette: readonly Vector[]): PaletteHues {
  const hues: PaletteHues = { indices: [], hues: [], levels: [] }
  palette.forEach((colour, index) => {
    if (isNeutral(colour)) return
    hues.indices.push(index)
    hues.hues.push(calculateHue(colour))
    hues.levels.push(luminance(colour))
  })
  return hues
}

/**
 * The closest colour of the pixel's hue no lighter than the pixel, and the
 * closest no darker. Null for a neutral pixel, or when one side is missing:
 * then nothing of its hue can be dithered into it.
 */
export function findHueBracket(
  pixel: Vector,
  palette: readonly Vector[],
  distFn: DistanceFn
): HueBracket | null {
  return bracketIn(pixel, palette, paletteHues(palette), distFn)
}

function bracketIn(
  pixel: Vector,
  palette: readonly Vector[],
  colours: PaletteHues,
  distFn: DistanceFn
): HueBracket | null {
  if (isNeutral(pixel)) return null
  const hue = calculateHue(pixel)
  const level = luminance(pixel)
  let darker = -1
  let lighter = -1
  let darkerDistance = Number.POSITIVE_INFINITY
  let lighterDistance = Number.POSITIVE_INFINITY
  for (let k = 0; k < colours.indices.length; k++) {
    if (calculateHueDistance(hue, colours.hues[k]) > SAME_HUE_DEGREES) continue
    const index = colours.indices[k]
    const distance = distFn(pixel, palette[index])
    const colourLevel = colours.levels[k]
    if (colourLevel <= level && distance < darkerDistance) {
      darker = index
      darkerDistance = distance
    }
    if (colourLevel >= level && distance < lighterDistance) {
      lighter = index
      lighterDistance = distance
    }
  }
  return darker >= 0 && lighter >= 0 ? { darker, lighter } : null
}

/** Masks are 32-bit: a longer line palette keeps the plain search. */
const MAX_MASKED_COLOURS = 31

/**
 * Teaches the "keep the hue" rule to every ditherer. Each line palette it
 * hands out carries `allowedAt`, the colours a pixel of that line may take:
 * the two colours of its hue around it, or every colour when no such pair
 * exists. The bracket is found on the source pixel, before any threshold or
 * error moves it: on the moved pixel, a Bayer threshold pushes half the cells
 * out of the bracket and the grey comes back.
 *
 * @param source - The image before dithering, packed RGB. Read only here,
 *   before any ditherer runs, so a ditherer may then write into it.
 */
export function hueKeepingPalettes(
  palettes: LinePalettes,
  source: Float32Array,
  width: number,
  distFn: DistanceFn
): LinePalettes {
  const height = source.length / 3 / width
  // One array for the image: Ostromoukhov's reverse lines also ask for x = -1,
  // the last pixel of the line above.
  const masks = new Int32Array(width * height).fill(ALL_COLORS)
  const pixel = new Float32Array(3)
  const huesByPalette = new Map<readonly Vector[], PaletteHues>()
  const lines: LinePalette[] = []
  for (let y = 0; y < height; y++) {
    const line = palettes(y)
    const colours = line.paletteCS
    if (colours.length > MAX_MASKED_COLOURS) {
      lines.push(line)
      continue
    }
    let hues = huesByPalette.get(colours)
    if (!hues) {
      hues = paletteHues(colours)
      huesByPalette.set(colours, hues)
    }
    const rowStart = y * width
    for (let i = rowStart; i < rowStart + width; i++) {
      pixel[0] = source[i * 3]
      pixel[1] = source[i * 3 + 1]
      pixel[2] = source[i * 3 + 2]
      const bracket = bracketIn(pixel, colours, hues, distFn)
      masks[i] = bracket
        ? (1 << bracket.darker) | (1 << bracket.lighter)
        : ALL_COLORS
    }
    lines.push({ ...line, allowedAt: (x) => masks[rowStart + x] })
  }
  return (y) => lines[y]
}
