import { buildWeightedHistogram } from '../histogram'
import { mapAndDither } from '../map'
import { cachedDitherMaps } from '../map/dither-maps'
import {
  type DistanceFn,
  type DistanceMetric,
  getDistanceFn
} from '../metric/distance'
import type { Vector } from '../type'
import { countUniqueColors } from '../utils/count-unique-colors'
import type { SourceColorMapping } from './color-mapping-cache'
import {
  applyPaletteStrategyV2,
  type ColorCandidate,
  convertPreselectedToIndices,
  type PaletteStrategyName
} from './palette-strategies-v2'
import { selectTopIndices, selectTopIndicesCore } from './select-to-indices'

export type DitheringMode =
  | 'floydSteinberg'
  | 'bayer2x2'
  | 'bayer4x4'
  | 'bayer8x8'
  | 'atkinson'
  | 'halftone4x4'
  | 'ylioluma1'
  | 'ylioluma2'
  | 'blueNoise'
  | 'ostromoukhov'

export type DitheringConfig = {
  mode: DitheringMode | 'none'
  intensity: number // de 0 (off) à 1 (plein)
  useDiffusionCorrection?: boolean
  useOrderedCorrection?: boolean
  /**
   * Pixels twice as wide as tall (2:1). Ordered matrices become twice as tall
   * as wide, and error diffusion weighs horizontal neighbours less. Absent
   * means square pixels.
   */
  widePixels?: boolean
  /**
   * Keep the hue (D4): when two colours of a saturated pixel's hue bracket
   * it, the ditherer picks between those two only. Absent means the plain
   * nearest colour.
   */
  keepHue?: boolean
  /**
   * Edge attenuation (D2), from 0 to 1: on a contour, error diffusion passes
   * less error and ordered modes a smaller threshold. Absent means 0.
   */
  edgeAttenuation?: number
  /**
   * Contrast threshold (D3), in OKLab units: a pixel whose two closest
   * colours are further apart than this is dithered less, then not at all a
   * ramp further. Absent means no threshold.
   */
  contrastThreshold?: number
}

/** The dithering a new project starts with. */
export const DEFAULT_DITHERING_CONFIG: DitheringConfig = {
  mode: 'floydSteinberg',
  intensity: 0.5,
  useDiffusionCorrection: true,
  useOrderedCorrection: true
}

// Re-export PaletteStrategy type from palette-strategies-v2 for external use
export type PaletteStrategy = PaletteStrategyName

export type QuantizeConfig = {
  distanceMetric: DistanceMetric
  paletteStrategy?: PaletteStrategy
}

/**
 * Transforms an ImageData object into a cloned Uint8ClampedArray buffer.
 */
export function extractBuffer(imageData: ImageData): Uint8ClampedArray {
  return new Uint8ClampedArray(imageData.data)
}

export function bufferToVectors(data: Uint8ClampedArray): Vector<'RGB'>[] {
  const vectors: Vector<'RGB'>[] = []
  for (let i = 0; i < data.length; i += 4) {
    // Ignorer les pixels partiels (moins de 4 octets)
    if (i + 3 < data.length) {
      vectors.push([data[i], data[i + 1], data[i + 2]])
    }
  }
  return vectors
}

type CreateQuantizerInput = {
  buf: Uint8ClampedArray

  basePalette: Vector<'RGB'>[]
  preselected: Vector<'RGB'>[]
  quantConfig: QuantizeConfig
}

export function createQuantizer({
  buf,
  basePalette,
  preselected,
  quantConfig
}: CreateQuantizerInput) {
  const { distanceMetric, paletteStrategy } = quantConfig
  const distFn: DistanceFn = getDistanceFn('RGB', distanceMetric)

  const vecs = bufferToVectors(buf)
  const workingPal = basePalette.map((c) => [...c] as Vector)

  const preIdx = convertPreselectedToIndices(preselected, basePalette)

  const reducePalette = (limit: number): Vector[] => {
    const counts = new Uint32Array(
      buildWeightedHistogram(vecs, workingPal, distFn)
    )

    // Calculate relative threshold based on image size (0.1% of pixels, minimum 1)
    const totalPixels = vecs.length
    const relativeThreshold = Math.max(1, Math.floor(totalPixels * 0.001))

    // OPTIMISATION: Utiliser mode diversité pour les palettes moyennes (mode 0 = 16 couleurs)
    const useDiversityMode = limit >= 8 && limit <= 16

    const idxs = useDiversityMode
      ? selectTopIndicesCore(counts, preIdx, 16, {
          threshold: relativeThreshold,
          diversityMode: true,
          basePalette: workingPal
        })
      : selectTopIndices(counts, preIdx, 16, {
          threshold: relativeThreshold
        })

    const out = idxs.map((i: number) => workingPal[i])

    // Détection image "low-color" (ex: C64, ZX Spectrum) pour CPC Classic uniquement
    // CPC Plus a assez de couleurs (4096) pour un mapping direct efficace
    const isCPCClassic = basePalette.length <= 27
    const uniqueColorCount = countUniqueColors(buf, 16)
    const isLowColorImage = uniqueColorCount <= 16

    // Choisir la stratégie appropriée:
    // - Images low-color sur CPC Classic: utiliser distinct-mapping pour préserver les couleurs
    // - Mode 0 (>4 couleurs) standard: utiliser mode0-hue-diversity
    // - Modes 1-2 (≤4 couleurs): utiliser la stratégie utilisateur
    let effectiveStrategy: PaletteStrategyName | undefined

    if (isCPCClassic && isLowColorImage && limit > 4) {
      // Image retro sur CPC Classic: maximiser les couleurs distinctes
      effectiveStrategy = 'distinct-mapping'
    } else if (limit > 4) {
      // Mode 0 standard: diversité de teinte
      effectiveStrategy = 'mode0-hue-diversity'
    } else {
      // Modes 1-2: stratégie utilisateur
      effectiveStrategy = paletteStrategy
    }

    if (effectiveStrategy && limit <= 16) {
      // Construire les candidats avec fréquences à partir de l'histogramme
      const candidates: ColorCandidate[] = idxs.map((idx: number) => ({
        index: idx,
        frequency: counts[idx] / vecs.length,
        color: [...workingPal[idx]] as Vector,
        converted: [...workingPal[idx]] as Vector
      }))

      const strategyResult = applyPaletteStrategyV2(
        effectiveStrategy,
        candidates,
        limit,
        [...preIdx],
        {
          basePaletteSize: basePalette.length,
          // Pour distinct-mapping, passer la palette complète pour trouver des alternatives
          basePalette:
            effectiveStrategy === 'distinct-mapping' ? workingPal : undefined
        }
      )

      return strategyResult.selectedIndices.map(
        (idx) => [...workingPal[idx]] as Vector
      )
    }

    // Fallback: retourner les couleurs les plus fréquentes
    return out.slice(0, limit)
  }

  // The quantizer outlives the dithering settings: a slider move reuses the
  // contour and contrast maps of the previous preview.
  const ditherMaps = cachedDitherMaps()

  return {
    quantize: reducePalette,
    dither(
      data: ImageData,
      reducedPalette: Vector[],
      dithering: DitheringConfig,
      sourceColorMapping?: SourceColorMapping | null
    ): Uint8ClampedArray {
      return mapAndDither(
        extractBuffer(data),
        data.width,
        data.height,
        reducedPalette,
        dithering,
        'RGB',
        sourceColorMapping,
        ditherMaps
      )
    }
  }
}
