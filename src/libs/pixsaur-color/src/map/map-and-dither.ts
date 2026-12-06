import {
  lookupColorIndex,
  type SourceColorMapping
} from '../quant/color-mapping-cache'
import { getBlueNoiseThresholdRGB } from './blue-noise-texture'
import {
  diffusionWeights,
  horizontalSpacing,
  tallBayerMatrix,
  weighHorizontalLess
} from './wide-pixels'

const BAYER_MATRICES: Record<
  'bayer2x2' | 'bayer4x4' | 'bayer8x8' | 'atkinson' | 'halftone4x4',
  { size: number; matrix: number[][] }
> = {
  bayer2x2: {
    size: 2,
    matrix: [
      [0, 2],
      [3, 1]
    ]
  },
  bayer4x4: {
    size: 4,
    matrix: [
      [0, 8, 2, 10],
      [12, 4, 14, 6],
      [3, 11, 1, 9],
      [15, 7, 13, 5]
    ]
  },
  bayer8x8: {
    size: 8,
    matrix: [
      [0, 32, 8, 40, 2, 34, 10, 42],
      [48, 16, 56, 24, 50, 18, 58, 26],
      [12, 44, 4, 36, 14, 46, 6, 38],
      [60, 28, 52, 20, 62, 30, 54, 22],
      [3, 35, 11, 43, 1, 33, 9, 41],
      [51, 19, 59, 27, 49, 17, 57, 25],
      [15, 47, 7, 39, 13, 45, 5, 37],
      [63, 31, 55, 23, 61, 29, 53, 21]
    ]
  },
  atkinson: {
    size: 3,
    matrix: [
      [0, 1, 1],
      [1, 1, 1],
      [0, 1, 0]
    ]
  },
  halftone4x4: {
    size: 4,
    matrix: [
      [7, 13, 11, 4],
      [12, 16, 14, 8],
      [10, 15, 6, 2],
      [5, 9, 3, 1]
    ]
  }
}

function pseudoRandomVec(
  x: number,
  y: number,
  magnitude: number
): [number, number, number] {
  const seed = (x * 374761393 + y * 668265263) ^ (x * y)
  const h = (seed ^ (seed >>> 13)) * 1274126177
  const r1 = (((h >>> 0) & 0xff) / 255 - 0.5) * magnitude
  const r2 = (((h >>> 8) & 0xff) / 255 - 0.5) * magnitude
  const r3 = (((h >>> 16) & 0xff) / 255 - 0.5) * magnitude
  return [r1, r2, r3]
}

type PaletteBounds = {
  min: [number, number, number]
  max: [number, number, number]
}

interface DiffusionCorrectionOptions {
  enabled: boolean
  errorClamp: number
}

interface OrderedCorrectionOptions {
  enabled: boolean
}

/** Shared default so callers that omit `correction` reuse one frozen object. */
const DEFAULT_ORDERED_CORRECTION: OrderedCorrectionOptions = Object.freeze({
  enabled: true
})

/** Params for the error-diffusion ditherers (Floyd-Steinberg, Ostromoukhov). */
interface ErrorDiffusionDitherParams {
  bufCS: Float32Array
  width: number
  height: number
  palettes: LinePalettes
  distFn: DistanceFn
  intensity: number
  correction: DiffusionCorrectionOptions
  /** Pixels twice as wide as tall: horizontal neighbours get less error. */
  widePixels?: boolean
  /** How much each pixel is spared from dithering, 0 to 1 (`attenuationMap`). */
  attenuation?: Float32Array
}

/** Params for the blue-noise ditherer. */
interface BlueNoiseDitherParams {
  bufCS: Float32Array
  width: number
  height: number
  palettes: LinePalettes
  intensity: number
  distFn: DistanceFn
  correction?: OrderedCorrectionOptions
  attenuation?: Float32Array
}

function resolveDiffusionCorrectionOptions(
  config: DitheringConfig
): DiffusionCorrectionOptions {
  return {
    enabled: config.useDiffusionCorrection ?? true,
    errorClamp: 64
  }
}

function resolveOrderedCorrectionOptions(
  config: DitheringConfig
): OrderedCorrectionOptions {
  return {
    enabled: config.useOrderedCorrection ?? true
  }
}

function computePaletteBounds(paletteCS: Float32Array[]): PaletteBounds {
  const min: [number, number, number] = [255, 255, 255]
  const max: [number, number, number] = [0, 0, 0]

  for (const color of paletteCS) {
    if (color[0] < min[0]) min[0] = color[0]
    if (color[1] < min[1]) min[1] = color[1]
    if (color[2] < min[2]) min[2] = color[2]
    if (color[0] > max[0]) max[0] = color[0]
    if (color[1] > max[1]) max[1] = color[1]
    if (color[2] > max[2]) max[2] = color[2]
  }

  return { min, max }
}

function clampPixelToPaletteBounds(
  pixel: Float32Array,
  bounds: PaletteBounds,
  correction: DiffusionCorrectionOptions
): void {
  if (!correction.enabled) return

  pixel[0] = Math.max(bounds.min[0], Math.min(bounds.max[0], pixel[0]))
  pixel[1] = Math.max(bounds.min[1], Math.min(bounds.max[1], pixel[1]))
  pixel[2] = Math.max(bounds.min[2], Math.min(bounds.max[2], pixel[2]))
}

function clampErrorValue(
  value: number,
  correction: DiffusionCorrectionOptions
): number {
  if (!correction.enabled) return value
  return Math.max(
    -correction.errorClamp,
    Math.min(correction.errorClamp, value)
  )
}

function applyAtkinsonDither(
  bufCS: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes,
  config: DitheringConfig,
  distFn: DistanceFn,
  attenuation?: Float32Array
): Uint8ClampedArray {
  const { intensity } = config
  const out = new Uint8ClampedArray(width * height * 4)
  const pixel = new Float32Array(3)
  const errorBuf = new Float32Array(bufCS) // copy
  const correction = resolveDiffusionCorrectionOptions(config)

  // Atkinson diffusion offsets (relative to current pixel)
  const offsets = [
    [1, 0],
    [2, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
    [0, 2]
  ]
  // 1/8 of the error to each neighbour: 2/8 is deliberately lost.
  const baseWeights = offsets.map(() => 1 / 8)
  const weights = diffusionWeights(
    baseWeights,
    offsets.map(([, dy]) => dy === 0),
    config.widePixels === true
  )

  const context: AtkinsonContext = {
    width,
    height,
    errorBuf,
    out,
    pixel,
    paletteCS: [],
    paletteOut: [],
    distFn,
    intensity,
    offsets,
    weights,
    bounds: computePaletteBounds([]),
    correction,
    attenuation
  }

  for (let y = 0; y < height; y++) {
    setLinePalette(context, palettes(y))
    for (let x = 0; x < width; x++) {
      processAtkinsonPixel(x, y, context)
    }
  }

  return out
}

/**
 * Points a diffusion context at the scanline's palette. The bounds are part of
 * the palette, not of the image, so they move with it.
 */
function setLinePalette(
  context: LinePaletteHolder,
  { paletteCS, paletteOut, allowedAt }: LinePalette
): void {
  context.paletteCS = paletteCS
  context.paletteOut = paletteOut
  context.allowedAt = allowedAt
  context.bounds = computePaletteBounds(paletteCS)
}

/** Index of the line color closest to `pixelCS` that pixel `x` may take. */
function closestIndex(
  line: Pick<LinePalette, 'paletteCS' | 'allowedAt'>,
  pixelCS: Float32Array,
  x: number,
  distFn: DistanceFn
): number {
  return findClosestColorIndex(
    pixelCS,
    line.paletteCS,
    distFn,
    line.allowedAt?.(x)
  )
}

/** Writes the line color closest to `pixelCS` that pixel `x` may take. */
function writeClosest(
  out: Uint8ClampedArray,
  i4: number,
  pixelCS: Float32Array,
  line: LinePalette,
  x: number,
  distFn: DistanceFn
): void {
  const best = closestIndex(line, pixelCS, x, distFn)
  const rgb = line.paletteOut[best]
  out[i4 + 0] = rgb[0]
  out[i4 + 1] = rgb[1]
  out[i4 + 2] = rgb[2]
  out[i4 + 3] = 255
}

/**
 * The palette state an error-diffusion context carries, swapped once per
 * scanline by {@link setLinePalette}.
 */
interface LinePaletteHolder {
  paletteCS: Float32Array[]
  paletteOut: Uint8ClampedArray[]
  allowedAt?: (x: number) => CandidateMask
  bounds: PaletteBounds
}

/**
 * Context object for Atkinson dithering to reduce parameter count
 */
interface AtkinsonContext extends LinePaletteHolder {
  width: number
  height: number
  errorBuf: Float32Array
  out: Uint8ClampedArray
  pixel: Float32Array
  distFn: DistanceFn
  intensity: number
  offsets: number[][]
  weights: number[]
  correction: DiffusionCorrectionOptions
  attenuation?: Float32Array
}

/**
 * Helper function to process a single pixel in Atkinson dithering
 * Reduces cognitive complexity by extracting pixel processing logic
 */
function processAtkinsonPixel(
  x: number,
  y: number,
  context: AtkinsonContext
): void {
  const { width, errorBuf, out, pixel, paletteCS, paletteOut, distFn } = context

  const idx = y * width + x
  const i3 = idx * 3
  const i4 = idx * 4

  // Get pixel with accumulated error
  pixel[0] = errorBuf[i3]
  pixel[1] = errorBuf[i3 + 1]
  pixel[2] = errorBuf[i3 + 2]
  clampPixelToPaletteBounds(pixel, context.bounds, context.correction)

  // Find nearest palette color
  const bestIndex = closestIndex(context, pixel, x, distFn)

  // Set output color
  const color = paletteOut[bestIndex]
  out[i4 + 0] = color[0]
  out[i4 + 1] = color[1]
  out[i4 + 2] = color[2]
  out[i4 + 3] = 255

  // Compute and distribute error
  distributeAtkinsonError(x, y, pixel, paletteCS[bestIndex], context)
}

/**
 * Helper function to distribute Atkinson dithering error
 * Reduces cognitive complexity by extracting error diffusion logic
 */
function distributeAtkinsonError(
  x: number,
  y: number,
  pixel: Float32Array,
  paletteColor: Float32Array,
  context: AtkinsonContext
): void {
  const { width, height, errorBuf, intensity, offsets, weights } = context

  // Compute error
  const errR = clampErrorValue(
    (pixel[0] - paletteColor[0]) * intensity,
    context.correction
  )
  const errG = clampErrorValue(
    (pixel[1] - paletteColor[1]) * intensity,
    context.correction
  )
  const errB = clampErrorValue(
    (pixel[2] - paletteColor[2]) * intensity,
    context.correction
  )

  const at = y * width + x
  for (let k = 0; k < offsets.length; k++) {
    const [dx, dy] = offsets[k]
    const nx = x + dx
    const ny = y + dy
    if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
      const n = ny * width + nx
      const nIdx = n * 3
      const weight = weights[k] * errorPassing(context.attenuation, at, n)
      errorBuf[nIdx + 0] += errR * weight
      errorBuf[nIdx + 1] += errG * weight
      errorBuf[nIdx + 2] += errB * weight
    }
  }
}

export function applyYliluoma1Dither(
  bufCS: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes,
  config: DitheringConfig,
  distFn: DistanceFn,
  attenuation?: Float32Array
): Uint8ClampedArray {
  const { intensity } = config
  const { size, matrix } = BAYER_MATRICES.bayer8x8
  const out = new Uint8ClampedArray(width * height * 4)
  const pixel = new Float32Array(3)

  for (let y = 0; y < height; y++) {
    const line = palettes(y)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const o = i * 4

      pixel[0] = bufCS[i * 3 + 0]
      pixel[1] = bufCS[i * 3 + 1]
      pixel[2] = bufCS[i * 3 + 2]

      const tx = x % size
      const ty = y % size
      const t =
        (matrix[ty][tx] / (size * size) - 0.5) * thresholdKept(attenuation, i)
      const [dx, dy, dz] = pseudoRandomVec(x, y, intensity * t * 2 * 255)

      pixel[0] = Math.max(0, Math.min(255, pixel[0] + dx))
      pixel[1] = Math.max(0, Math.min(255, pixel[1] + dy))
      pixel[2] = Math.max(0, Math.min(255, pixel[2] + dz))

      writeClosest(out, o, pixel, line, x, distFn)
    }
  }

  return out
}

export function applyYliluoma2Dither(
  bufCS: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes,
  config: DitheringConfig,
  distFn: DistanceFn,
  attenuation?: Float32Array
): Uint8ClampedArray {
  const { intensity } = config
  const { size, matrix } = BAYER_MATRICES.bayer8x8
  const out = new Uint8ClampedArray(width * height * 4)
  const pixel = new Float32Array(3)
  const errorBuf = new Float32Array(width * height * 3)
  const pair: ClosestPair = { best: -1, second: -1 }

  for (let y = 0; y < height; y++) {
    const { paletteCS, paletteOut, allowedAt } = palettes(y)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const i3 = i * 3
      const o4 = i * 4

      // Clamp accumulated values to valid range to prevent overflow
      const r = Math.max(0, Math.min(255, bufCS[i3 + 0] + errorBuf[i3 + 0]))
      const g = Math.max(0, Math.min(255, bufCS[i3 + 1] + errorBuf[i3 + 1]))
      const b = Math.max(0, Math.min(255, bufCS[i3 + 2] + errorBuf[i3 + 2]))

      pixel[0] = r
      pixel[1] = g
      pixel[2] = b

      findTwoClosest(pixel, paletteCS, distFn, allowedAt?.(x), pair)
      const { best, second } = pair

      const t = matrix[y % size][x % size] / (size * size)
      const w = Math.max(0, Math.min(1, (t - 0.5) * intensity + 0.5))
      // Half the cells take the second colour at any intensity; a contour
      // raises the bar until none does.
      const secondFrom = 1 - thresholdKept(attenuation, i) / 2
      // A mask may leave a single colour: no second one to mix in.
      const mix = w < secondFrom || second < 0 ? best : second

      const errR = r - paletteCS[mix][0]
      const errG = g - paletteCS[mix][1]
      const errB = b - paletteCS[mix][2]

      errorBuf[i3 + 0] = errR * intensity
      errorBuf[i3 + 1] = errG * intensity
      errorBuf[i3 + 2] = errB * intensity

      const [or, og, ob] = paletteOut[mix]
      out[o4 + 0] = or
      out[o4 + 1] = og
      out[o4 + 2] = ob
      out[o4 + 3] = 255
    }
  }

  return out
}

/**
 * The threshold matrix of an ordered mode. With wide pixels the Bayer
 * matrices become twice as tall as wide; the halftone keeps its square cell.
 */
function bayerMatrix(mode: BayerMode, widePixels: boolean): number[][] {
  const { matrix } = BAYER_MATRICES[mode]
  return widePixels && mode !== 'halftone4x4' ? tallBayerMatrix(matrix) : matrix
}

export function applyBayerDither(
  bufCS: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes,
  bayerConfig: BayerConfig,
  distFn: DistanceFn,
  attenuation?: Float32Array
): Uint8ClampedArray {
  const { config, mode } = bayerConfig
  const { intensity } = config
  const out = new Uint8ClampedArray(width * height * 4)
  const matrix = bayerMatrix(mode, config.widePixels === true)
  const rows = matrix.length
  const cols = matrix[0].length
  const pixelCS = new Float32Array(3)
  const correction = resolveOrderedCorrectionOptions(config)

  for (let y = 0; y < height; y++) {
    const line = palettes(y)
    const { paletteCS, paletteOut } = line
    // Adaptive amplitude: scale by 1/sqrt(paletteSize) so larger palettes get
    // less noise. Per scanline, because raster palettes vary in size.
    const amplitude = correction.enabled
      ? intensity * (255 / Math.sqrt(paletteCS.length))
      : intensity * 255

    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const i3 = i * 3
      const i4 = i * 4

      const origR = bufCS[i3]
      const origG = bufCS[i3 + 1]
      const origB = bufCS[i3 + 2]

      // Skip perturbation if pixel already exactly matches a palette color
      if (correction.enabled) {
        pixelCS[0] = origR
        pixelCS[1] = origG
        pixelCS[2] = origB
        const exactIdx = findClosestColorIndex(pixelCS, paletteCS, distFn)
        if (distFn(pixelCS, paletteCS[exactIdx]) < 1e-4) {
          const rgb = paletteOut[exactIdx]
          out[i4 + 0] = rgb[0]
          out[i4 + 1] = rgb[1]
          out[i4 + 2] = rgb[2]
          out[i4 + 3] = 255
          continue
        }
      }

      const bayerVal = matrix[y % rows][x % cols]
      const threshold =
        (bayerVal / (rows * cols) - 0.5) *
        amplitude *
        thresholdKept(attenuation, i)

      pixelCS[0] = Math.max(0, Math.min(255, origR + threshold))
      pixelCS[1] = Math.max(0, Math.min(255, origG + threshold))
      pixelCS[2] = Math.max(0, Math.min(255, origB + threshold))

      writeClosest(out, i4, pixelCS, line, x, distFn)
    }
  }

  return out
}

export function applyNoDither(
  bufCS: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes,
  distFn: DistanceFn,
  sourceColorMapping?: SourceColorMapping | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4)
  const pixelCS = new Float32Array(3)

  // Vérifier si le mode distinct-mapping est actif
  const useDirectMapping = !!sourceColorMapping

  for (let y = 0; y < height; y++) {
    const { paletteCS, paletteOut } = palettes(y)

    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const i3 = i * 3
      pixelCS[0] = bufCS[i3]
      pixelCS[1] = bufCS[i3 + 1]
      pixelCS[2] = bufCS[i3 + 2]

      let bestI = 0

      // Si distinct-mapping est actif, utiliser le mapping direct
      if (useDirectMapping) {
        const r = Math.round(pixelCS[0])
        const g = Math.round(pixelCS[1])
        const b = Math.round(pixelCS[2])
        const mappedIdx = lookupColorIndex(sourceColorMapping, r, g, b)
        if (mappedIdx === undefined) {
          bestI = findClosestColorIndex(pixelCS, paletteCS, distFn)
        } else {
          bestI = mappedIdx
        }
      } else {
        bestI = findClosestColorIndex(pixelCS, paletteCS, distFn)
      }

      const outIdx = i * 4
      const color = paletteOut[bestI]
      out[outIdx + 0] = color[0]
      out[outIdx + 1] = color[1]
      out[outIdx + 2] = color[2]
      out[outIdx + 3] = 255
    }
  }

  return out
}

export function applyBlueNoiseDither({
  bufCS,
  width,
  height,
  palettes,
  intensity,
  distFn,
  correction = DEFAULT_ORDERED_CORRECTION,
  attenuation
}: BlueNoiseDitherParams): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4)
  const pixelCS = new Float32Array(3)

  for (let y = 0; y < height; y++) {
    const line = palettes(y)
    const { paletteCS, paletteOut } = line
    // Adaptive amplitude: scale by 1/sqrt(paletteSize) so larger palettes get
    // less noise. Per scanline, because raster palettes vary in size.
    const scale = correction.enabled
      ? intensity * (255 / Math.sqrt(paletteCS.length))
      : intensity * 255

    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const i3 = i * 3
      const i4 = i * 4

      const origR = bufCS[i3]
      const origG = bufCS[i3 + 1]
      const origB = bufCS[i3 + 2]

      // Skip perturbation if pixel already exactly matches a palette color
      if (correction.enabled) {
        pixelCS[0] = origR
        pixelCS[1] = origG
        pixelCS[2] = origB
        const exactIdx = findClosestColorIndex(pixelCS, paletteCS, distFn)
        if (distFn(pixelCS, paletteCS[exactIdx]) < 1e-4) {
          const rgb = paletteOut[exactIdx]
          out[i4 + 0] = rgb[0]
          out[i4 + 1] = rgb[1]
          out[i4 + 2] = rgb[2]
          out[i4 + 3] = 255
          continue
        }
      }

      // Get decorrelated blue noise thresholds for each RGB channel
      // This prevents pixels from clustering together
      const [tR, tG, tB] = getBlueNoiseThresholdRGB(x, y)
      const amplitude = scale * thresholdKept(attenuation, i)

      // Apply per-channel dithering
      pixelCS[0] = Math.max(0, Math.min(255, origR + tR * amplitude))
      pixelCS[1] = Math.max(0, Math.min(255, origG + tG * amplitude))
      pixelCS[2] = Math.max(0, Math.min(255, origB + tB * amplitude))

      writeClosest(out, i4, pixelCS, line, x, distFn)
    }
  }

  return out
}

// ============================================================================
// Ostromoukhov Error Diffusion
// ============================================================================

import {
  getOstromoukhovCoefficients,
  ostromoukhovLevel
} from './ostromoukhov-coefficients'

/** Which of Ostromoukhov's [right, down-left, down] neighbours is horizontal. */
const OSTROMOUKHOV_HORIZONTAL = [true, false, false]

let wideOstromoukhovTable: readonly number[][] | undefined

/** Ostromoukhov's coefficients weighed for wide pixels, built on first use. */
function wideOstromoukhovCoefficients(intensity: number): readonly number[] {
  wideOstromoukhovTable ??= Array.from({ length: 256 }, (_, level) =>
    weighHorizontalLess(
      getOstromoukhovCoefficients(level),
      OSTROMOUKHOV_HORIZONTAL
    )
  )
  return wideOstromoukhovTable[ostromoukhovLevel(intensity)]
}

/**
 * Ostromoukhov error diffusion dithering
 *
 * Uses intensity-dependent coefficients to produce blue-noise spectra
 * and eliminate worm artifacts. Only diffuses to 3 neighbors (faster than F-S).
 *
 * Pattern (serpentine scan):
 *   Left-to-right:  X -> right, down-left, down
 *   Right-to-left:  X -> left, down-right, down
 */
export function applyOstromoukhovDither({
  bufCS,
  width,
  height,
  palettes,
  distFn,
  intensity,
  correction,
  widePixels = false,
  attenuation
}: ErrorDiffusionDitherParams): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4)
  const pixelCS = new Float32Array(3)
  const errorBuf = new Float32Array(bufCS) // working copy
  const w3 = width * 3
  const coefficientsFor = widePixels
    ? wideOstromoukhovCoefficients
    : getOstromoukhovCoefficients

  let leftToRight = true

  for (let y = 0; y < height; y++) {
    const line = palettes(y)
    const { paletteCS, paletteOut } = line
    const bounds = computePaletteBounds(paletteCS)
    const xStart = leftToRight ? 0 : width - 1
    const xEnd = leftToRight ? width : -1 // exclusive on both sides
    const xStep = leftToRight ? 1 : -1

    for (let x = xStart; x !== xEnd; x += xStep) {
      const idx = y * width + x
      const idx3 = idx * 3
      const idx4 = idx * 4

      // Get current pixel value
      pixelCS[0] = errorBuf[idx3]
      pixelCS[1] = errorBuf[idx3 + 1]
      pixelCS[2] = errorBuf[idx3 + 2]
      clampPixelToPaletteBounds(pixelCS, bounds, correction)

      // Find nearest palette color
      const bestIndex = closestIndex(line, pixelCS, x, distFn)

      // Set output color
      const color = paletteOut[bestIndex]
      out[idx4 + 0] = color[0]
      out[idx4 + 1] = color[1]
      out[idx4 + 2] = color[2]
      out[idx4 + 3] = 255

      // Compute quantization error
      const palColor = paletteCS[bestIndex]
      const err0 = clampErrorValue(
        (pixelCS[0] - palColor[0]) * intensity,
        correction
      )
      const err1 = clampErrorValue(
        (pixelCS[1] - palColor[1]) * intensity,
        correction
      )
      const err2 = clampErrorValue(
        (pixelCS[2] - palColor[2]) * intensity,
        correction
      )

      // Get intensity-dependent coefficients
      // Use average luminance for coefficient lookup
      const avgIntensity = (pixelCS[0] + pixelCS[1] + pixelCS[2]) / 3
      const [right, downLeft, down] = coefficientsFor(avgIntensity)

      // Distribute error to neighbors (serpentine pattern)
      // Right (or left if going right-to-left)
      const rightX = x + xStep
      if (rightX >= 0 && rightX < width) {
        const rightIdx = idx3 + xStep * 3
        const rightCoef = right * errorPassing(attenuation, idx, idx + xStep)
        errorBuf[rightIdx + 0] += err0 * rightCoef
        errorBuf[rightIdx + 1] += err1 * rightCoef
        errorBuf[rightIdx + 2] += err2 * rightCoef
      }

      // Down-left (or down-right if going right-to-left)
      const downLeftX = x - xStep
      if (y + 1 < height && downLeftX >= 0 && downLeftX < width) {
        const downLeftIdx = idx3 - xStep * 3 + w3
        const downLeftCoef =
          downLeft * errorPassing(attenuation, idx, idx + width - xStep)
        errorBuf[downLeftIdx + 0] += err0 * downLeftCoef
        errorBuf[downLeftIdx + 1] += err1 * downLeftCoef
        errorBuf[downLeftIdx + 2] += err2 * downLeftCoef
      }

      // Down
      if (y + 1 < height) {
        const downIdx = idx3 + w3
        const downCoef = down * errorPassing(attenuation, idx, idx + width)
        errorBuf[downIdx + 0] += err0 * downCoef
        errorBuf[downIdx + 1] += err1 * downCoef
        errorBuf[downIdx + 2] += err2 * downCoef
      }
    }

    // Serpentine: alternate direction each line
    leftToRight = !leftToRight
  }

  return out
}

import { logger } from '@/core'
import {
  DISTANCE_METRICS_BY_COLORSPACE,
  type DistanceFn,
  getDistanceFn
} from '../metric/distance'
import {
  type CandidateMask,
  type ClosestPair,
  findClosestColorIndex,
  findTwoClosest
} from '../metric/find-closest'
import type { DitheringConfig } from '../quant'
import type { ColorSpace, Vector } from '../type'
import { strengthsFromGaps } from './contrast-strength'
import { type DitherMaps, uncachedDitherMaps } from './dither-maps'
import { errorPassing, thresholdKept } from './edge-strength'
import { hueKeepingPalettes } from './keep-hue'
import {
  constantPalettes,
  type LinePalette,
  type LinePalettes
} from './line-palette'

/** Floyd-Steinberg neighbours as [dx, dy, weight]. */
const FS_KERNEL: readonly (readonly [number, number, number])[] = [
  [1, 0, 7 / 16],
  [-1, 1, 3 / 16],
  [0, 1, 5 / 16],
  [1, 1, 1 / 16]
]

export function applyFloydSteinbergDither({
  bufCS,
  width,
  height,
  palettes,
  distFn,
  intensity,
  correction,
  widePixels = false,
  attenuation
}: ErrorDiffusionDitherParams): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4)
  const pixelCS = new Float32Array(3)

  const weights = diffusionWeights(
    FS_KERNEL.map(([, , weight]) => weight),
    FS_KERNEL.map(([, dy]) => dy === 0),
    widePixels
  ).map((w) => w * intensity)

  const context: FloydSteinbergContext = {
    bufCS,
    width,
    height,
    out,
    pixelCS,
    paletteCS: [],
    paletteOut: [],
    distFn,
    weights,
    bounds: computePaletteBounds([]),
    correction,
    attenuation
  }

  for (let y = 0; y < height; y++) {
    setLinePalette(context, palettes(y))
    for (let x = 0; x < width; x++) {
      processFloydSteinbergPixel(x, y, context)
    }
  }

  return out
}

type BayerMode = 'bayer2x2' | 'bayer4x4' | 'bayer8x8' | 'halftone4x4'

/**
 * Context object for Bayer dithering to reduce parameter count
 */
interface BayerConfig {
  config: DitheringConfig
  mode: BayerMode
}

/**
 * Context object for Floyd-Steinberg dithering to reduce parameter count
 */
interface FloydSteinbergContext extends LinePaletteHolder {
  bufCS: Float32Array
  width: number
  height: number
  out: Uint8ClampedArray
  pixelCS: Float32Array
  distFn: DistanceFn
  weights: number[]
  correction: DiffusionCorrectionOptions
  attenuation?: Float32Array
}

/**
 * Helper function to process a single pixel in Floyd-Steinberg dithering
 * Reduces cognitive complexity by extracting pixel processing logic
 */
function processFloydSteinbergPixel(
  x: number,
  y: number,
  context: FloydSteinbergContext
): void {
  const { bufCS, width, out, pixelCS, paletteCS, paletteOut, distFn } = context

  const idx3 = (y * width + x) * 3

  // Get current pixel value
  pixelCS[0] = bufCS[idx3]
  pixelCS[1] = bufCS[idx3 + 1]
  pixelCS[2] = bufCS[idx3 + 2]
  clampPixelToPaletteBounds(pixelCS, context.bounds, context.correction)

  // Find nearest palette color
  const bestIndex = closestIndex(context, pixelCS, x, distFn)

  // Set output color
  const outIdx = (y * width + x) * 4
  const color = paletteOut[bestIndex]
  out[outIdx + 0] = color[0]
  out[outIdx + 1] = color[1]
  out[outIdx + 2] = color[2]
  out[outIdx + 3] = 255

  // Compute and distribute quantization error
  distributeFloydSteinbergError(x, y, pixelCS, paletteCS[bestIndex], context)
}

/**
 * Helper function to distribute Floyd-Steinberg dithering error
 * Reduces cognitive complexity by extracting error diffusion logic
 */
function distributeFloydSteinbergError(
  x: number,
  y: number,
  pixel: Float32Array,
  paletteColor: Float32Array,
  context: FloydSteinbergContext
): void {
  const { bufCS, width, height, weights } = context

  const at = y * width + x

  // Compute quantization error
  const err0 = clampErrorValue(pixel[0] - paletteColor[0], context.correction)
  const err1 = clampErrorValue(pixel[1] - paletteColor[1], context.correction)
  const err2 = clampErrorValue(pixel[2] - paletteColor[2], context.correction)

  // Distribute error to neighboring pixels
  for (let k = 0; k < FS_KERNEL.length; k++) {
    const [dx, dy] = FS_KERNEL[k]
    const tx = x + dx
    const ty = y + dy
    if (tx >= 0 && tx < width && ty >= 0 && ty < height) {
      const target = ty * width + tx
      const t3 = target * 3
      const weight = weights[k] * errorPassing(context.attenuation, at, target)
      bufCS[t3 + 0] += err0 * weight
      bufCS[t3 + 1] += err1 * weight
      bufCS[t3 + 2] += err2 * weight
    }
  }
}

type DitherFn = (
  bufCS: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes,
  config: DitheringConfig,
  distFn: DistanceFn,
  attenuation?: Float32Array
) => Uint8ClampedArray

const DITHER_MODES: Record<string, DitherFn> = {
  none: (bufCS, width, height, palettes, _config, distFn) =>
    applyNoDither(bufCS, width, height, palettes, distFn),

  floydSteinberg: (
    bufCS,
    width,
    height,
    palettes,
    config,
    distFn,
    attenuation
  ) =>
    applyFloydSteinbergDither({
      bufCS,
      width,
      height,
      palettes,
      distFn,
      intensity: config.intensity,
      correction: resolveDiffusionCorrectionOptions(config),
      widePixels: config.widePixels,
      attenuation
    }),

  bayer2x2: (bufCS, width, height, palettes, config, distFn, attenuation) =>
    applyBayerDither(
      bufCS,
      width,
      height,
      palettes,
      { config, mode: 'bayer2x2' },
      distFn,
      attenuation
    ),

  bayer4x4: (bufCS, width, height, palettes, config, distFn, attenuation) =>
    applyBayerDither(
      bufCS,
      width,
      height,
      palettes,
      { config, mode: 'bayer4x4' },
      distFn,
      attenuation
    ),

  bayer8x8: (bufCS, width, height, palettes, config, distFn, attenuation) =>
    applyBayerDither(
      bufCS,
      width,
      height,
      palettes,
      { config, mode: 'bayer8x8' },
      distFn,
      attenuation
    ),

  ylioluma1: (bufCS, width, height, palettes, config, distFn, attenuation) =>
    applyYliluoma1Dither(
      bufCS,
      width,
      height,
      palettes,
      config,
      distFn,
      attenuation
    ),

  ylioluma2: (bufCS, width, height, palettes, config, distFn, attenuation) =>
    applyYliluoma2Dither(
      bufCS,
      width,
      height,
      palettes,
      config,
      distFn,
      attenuation
    ),

  atkinson: (bufCS, width, height, palettes, config, distFn, attenuation) =>
    applyAtkinsonDither(
      bufCS,
      width,
      height,
      palettes,
      config,
      distFn,
      attenuation
    ),

  halftone4x4: (bufCS, width, height, palettes, config, distFn, attenuation) =>
    applyBayerDither(
      bufCS,
      width,
      height,
      palettes,
      { config, mode: 'halftone4x4' },
      distFn,
      attenuation
    ),

  blueNoise: (bufCS, width, height, palettes, config, distFn, attenuation) =>
    applyBlueNoiseDither({
      bufCS,
      width,
      height,
      palettes,
      intensity: config.intensity,
      distFn,
      correction: resolveOrderedCorrectionOptions(config),
      attenuation
    }),

  ostromoukhov: (bufCS, width, height, palettes, config, distFn, attenuation) =>
    applyOstromoukhovDither({
      bufCS,
      width,
      height,
      palettes,
      distFn,
      intensity: config.intensity,
      correction: resolveDiffusionCorrectionOptions(config),
      widePixels: config.widePixels,
      attenuation
    })
}

/**
 * Builds one scanline's palette: deduplicated on the rounded RGB triple, and
 * never empty (an empty palette falls back to black, so the ditherers can
 * index `paletteOut` unconditionally).
 */
function buildPalette(palette: Vector[]): LinePalette {
  const seen = new Set<string>()
  const paletteOut: Uint8ClampedArray[] = []
  const paletteCS: Float32Array[] = []

  for (const color of palette) {
    const rgb = Array.from(color).map((v) => Math.round(v))
    const key = rgb.join(',')
    if (!seen.has(key)) {
      seen.add(key)
      paletteOut.push(Uint8ClampedArray.from([...rgb, 255]))
      paletteCS.push(Float32Array.from(color))
    }
  }

  // Ensure we have at least one color (fallback to black if palette is empty)
  if (paletteOut.length === 0) {
    paletteOut.push(Uint8ClampedArray.from([0, 0, 0, 255]))
    paletteCS.push(Float32Array.from([0, 0, 0]))
  }

  return { paletteOut, paletteCS }
}

/** Drops the alpha channel: the ditherers work on packed RGB triples. */
function toWorkingBuffer(
  srcData: Uint8ClampedArray,
  pixelCount: number
): Float32Array {
  const bufCS = new Float32Array(pixelCount * 3)
  for (let i = 0, j = 0; i < srcData.length; i += 4, j += 3) {
    bufCS[j] = srcData[i]
    bufCS[j + 1] = srcData[i + 1]
    bufCS[j + 2] = srcData[i + 2]
  }
  return bufCS
}

export function mapAndDither(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  palette: Vector[],
  config: DitheringConfig,
  colorSpace: ColorSpace,
  sourceColorMapping?: SourceColorMapping | null,
  maps: DitherMaps = uncachedDitherMaps
): Uint8ClampedArray {
  const { mode } = config
  const N = width * height

  const distFn = getDistanceFn(
    colorSpace,
    DISTANCE_METRICS_BY_COLORSPACE[colorSpace][0]
  )

  const bufCS = toWorkingBuffer(srcData, N)

  const palettes = constantPalettes(buildPalette(palette))

  // Si distinct-mapping est actif, forcer applyNoDither (pas de dithering)
  // pour garantir le mapping 1:1 des couleurs source vers palette
  if (sourceColorMapping) {
    return applyNoDither(
      bufCS,
      width,
      height,
      palettes,
      distFn,
      sourceColorMapping
    )
  }

  return runDither(mode, bufCS, width, height, palettes, config, distFn, maps)
}

/** Whether the config dithers at all, rather than only mapping. */
export function isDitheringActive(
  dithering: Pick<DitheringConfig, 'mode' | 'intensity'>
): boolean {
  return dithering.mode !== 'none' && dithering.intensity > 0
}

/**
 * Whether the ditherers follow the "keep the hue" rule (D4). Without
 * dithering the rule stays off: it would still change the nearest colour.
 */
export function keepsHue(
  dithering: Pick<DitheringConfig, 'keepHue' | 'mode' | 'intensity'>
): boolean {
  return Boolean(dithering.keepHue) && isDitheringActive(dithering)
}

/**
 * Looks the mode up in the one registry and runs it. Unknown modes produce a
 * transparent image rather than a throw, as they always have.
 */
function runDither(
  mode: DitheringConfig['mode'],
  bufCS: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes,
  config: DitheringConfig,
  distFn: DistanceFn,
  maps: DitherMaps
): Uint8ClampedArray {
  const ditherFn = DITHER_MODES[mode]
  if (!ditherFn) {
    logger.warn(`Unsupported dithering mode: ${mode}`)
    return new Uint8ClampedArray(width * height * 4)
  }
  const linePalettes = keepsHue(config)
    ? hueKeepingPalettes(palettes, bufCS, width, distFn)
    : palettes
  return ditherFn(
    bufCS,
    width,
    height,
    linePalettes,
    config,
    distFn,
    attenuationMap(bufCS, width, height, linePalettes, config, distFn, maps)
  )
}

/**
 * How much each pixel is spared from dithering, from 0 to 1: the stronger of
 * its contour (D2) and its contrast (D3). Read before any ditherer writes into
 * `bufCS`. Undefined when nothing is attenuated.
 */
function attenuationMap(
  bufCS: Float32Array,
  width: number,
  height: number,
  palettes: LinePalettes,
  config: DitheringConfig,
  distFn: DistanceFn,
  maps: DitherMaps
): Float32Array | undefined {
  if (!isDitheringActive(config)) return undefined
  const contours = contourStrengths(bufCS, width, config, maps)
  const threshold = config.contrastThreshold
  if (threshold === undefined) return contours
  const contrast = strengthsFromGaps(
    maps.gaps(bufCS, width, height, palettes, distFn),
    threshold
  )
  if (contours) {
    for (let i = 0; i < contrast.length; i++) {
      contrast[i] = Math.max(contrast[i], contours[i])
    }
  }
  return contrast
}

/**
 * Contour strength per pixel scaled by the slider; undefined at 0. A new
 * array: the edges may come from a cache.
 */
function contourStrengths(
  bufCS: Float32Array,
  width: number,
  config: DitheringConfig,
  maps: DitherMaps
): Float32Array | undefined {
  const slider = config.edgeAttenuation ?? 0
  if (slider <= 0) return undefined
  const edges = maps.edges(bufCS, width, {
    horizontalSpacing: horizontalSpacing(config.widePixels)
  })
  return edges.map((strength) => strength * slider)
}

/**
 * Apply dithering with dynamic per-line palettes (for raster optimization).
 *
 * Same eleven modes as {@link mapAndDither} — the only difference is that the
 * palette is looked up per scanline instead of once. Error-diffusion modes are
 * included: the residual is diffused across line boundaries as usual, it is
 * simply quantized against whichever palette the receiving line carries.
 *
 * @param srcData - Source image data (RGBA)
 * @param width - Image width
 * @param height - Image height
 * @param getPaletteForLine - Returns the palette in force at line `y`
 * @param config - Dithering configuration
 * @param colorSpace - Color space for distance calculations
 * @returns RGBA image data after dithering
 */
export function mapAndDitherWithDynamicPalette(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  getPaletteForLine: (y: number) => Vector[],
  config: DitheringConfig,
  colorSpace: ColorSpace,
  maps: DitherMaps = uncachedDitherMaps
): Uint8ClampedArray {
  const distFn = getDistanceFn(
    colorSpace,
    DISTANCE_METRICS_BY_COLORSPACE[colorSpace][0]
  )

  return runDither(
    config.mode,
    toWorkingBuffer(srcData, width * height),
    width,
    height,
    perLinePalettes(getPaletteForLine),
    config,
    distFn,
    maps
  )
}

/**
 * A `LinePalettes` backed by a per-line lookup, memoized so a ditherer that
 * asks twice for the same scanline does not rebuild it.
 */
function perLinePalettes(
  getPaletteForLine: (y: number) => Vector[]
): LinePalettes {
  const cache = new Map<number, LinePalette>()
  return (y) => {
    const cached = cache.get(y)
    if (cached) return cached
    const built = buildPalette(getPaletteForLine(y))
    cache.set(y, built)
    return built
  }
}
