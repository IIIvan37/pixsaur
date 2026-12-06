/**
 * Simplified dithering controls for Settings panel
 * Contains only: raster switch, dithering mode selection, and intensity
 * Raster-specific controls (max changes, raster dithering) are in RasterTab
 */

import { Trans } from '@lingui/react/macro'
import { useAtom, useAtomValue } from 'jotai'
import { type ReactNode, useEffect, useId } from 'react'
import {
  denoiseAtom,
  ditheringAtom,
  effectiveModeConfigAtom,
  egxEnabledAtom,
  NEW_PROJECT_DITHERING
} from '@/app/store/config/config'
import { activeRenderingPathCapabilitiesAtom } from '@/app/store/preview/rendering-path'
import { rasterEnabledAtom } from '@/app/store/raster/raster'
import {
  ALL_DITHERING_MODES,
  getDefaultDitheringIntensity,
  getEGXCompatibleModes,
  getMaxDitheringIntensity,
  getRasterCompatibleModes,
  isEGXCompatibleMode,
  isRasterCompatibleMode,
  isWidePixelMode
} from '@/components/settings-panel/shared/dithering-modes'
import Flex from '@/components/ui/flex'
import { Select, SelectItem } from '@/components/ui/select'
import PixsaurSlider from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { hasWidePixels, isDitheringActive } from '@/domain/cpc'
import type { DitheringMode } from '@/libs/pixsaur-color/src'

type DitheringControlsProps = Readonly<{
  disabled?: boolean
}>

export function DitheringControls({
  disabled = false
}: DitheringControlsProps) {
  const [cfg, setCfg] = useAtom(ditheringAtom)
  const rasterEnabled = useAtomValue(rasterEnabledAtom)
  const egxEnabled = useAtomValue(egxEnabledAtom)
  const pathCapabilities = useAtomValue(activeRenderingPathCapabilitiesAtom)
  const [denoise, setDenoise] = useAtom(denoiseAtom)
  const modeConfig = useAtomValue(effectiveModeConfigAtom)

  // When raster is enabled, switch to a compatible dithering mode if current mode is incompatible
  useEffect(() => {
    if (
      rasterEnabled &&
      cfg.mode !== 'none' &&
      !isRasterCompatibleMode(cfg.mode)
    ) {
      // Switch to bayer2x2 as default compatible mode
      setCfg({
        ...cfg,
        mode: 'bayer2x2',
        intensity: getDefaultDitheringIntensity('bayer2x2')
      })
    }
  }, [rasterEnabled, cfg, setCfg])

  // When EGX is enabled, switch to a compatible mode if current mode is not supported
  useEffect(() => {
    if (egxEnabled && cfg.mode !== 'none' && !isEGXCompatibleMode(cfg.mode)) {
      // Switch to floydSteinberg as default EGX mode
      setCfg({
        ...cfg,
        mode: 'floydSteinberg',
        intensity: getDefaultDitheringIntensity('floydSteinberg')
      })
    }
  }, [egxEnabled, cfg, setCfg])

  const showCorrectionSwitch =
    cfg.mode === 'floydSteinberg' ||
    cfg.mode === 'atkinson' ||
    cfg.mode === 'ostromoukhov'

  const showOrderedCorrectionSwitch =
    cfg.mode === 'bayer2x2' ||
    cfg.mode === 'bayer4x4' ||
    cfg.mode === 'bayer8x8' ||
    cfg.mode === 'halftone4x4' ||
    cfg.mode === 'blueNoise'

  const showWidePixelsSwitch =
    hasWidePixels(modeConfig) &&
    pathCapabilities.sharedDitherSource &&
    isWidePixelMode(cfg.mode)

  // « Débruitage avant tramage », « Garder la teinte » and the edge attenuation.
  const showDitheringOnlySettings =
    pathCapabilities.sharedDitherSource && isDitheringActive(cfg)

  // Filter modes based on active features
  const getAvailableModes = () => {
    if (rasterEnabled) return getRasterCompatibleModes()
    if (egxEnabled) return getEGXCompatibleModes()
    return ALL_DITHERING_MODES
  }
  const availableModes = getAvailableModes()

  return (
    <>
      {/* Mode dithering final */}
      <Flex
        gap='var(--spacing-md)'
        wrap='wrap'
        justify='flex-start'
        align='flex-start'
      >
        <Flex direction='column' gap='var(--spacing-xs)' align='flex-start'>
          <div
            style={{
              fontFamily: 'var(--font-family)',
              fontSize: 'var(--font-size-sm)',
              color: 'var(--color-foreground)'
            }}
          >
            <Trans>Dithering final</Trans>
          </div>
          <Select
            value={cfg.mode}
            onValueChange={(value) => {
              const newMode = value as DitheringMode
              setCfg({
                ...cfg,
                mode: newMode,
                intensity: getDefaultDitheringIntensity(newMode)
              })
            }}
            disabled={disabled}
          >
            {availableModes.map((mode) => (
              <SelectItem key={mode.value} value={mode.value}>
                {mode.label}
              </SelectItem>
            ))}
          </Select>
        </Flex>

        {/* No gap: each slider already ends with a --spacing-md margin, and
            SettingSwitch gets the same one, so every control is spaced alike. */}
        <Flex
          direction='column'
          gap={0}
          align='stretch'
          style={{ minWidth: '200px', flex: 1 }}
        >
          <PixsaurSlider
            label={<Trans>Intensité</Trans>}
            min={0}
            max={toSliderValue(getMaxDitheringIntensity(cfg.mode))}
            value={toSliderValue(cfg.intensity)}
            defaultValue={
              cfg.mode === 'none'
                ? undefined
                : toSliderValue(getDefaultDitheringIntensity(cfg.mode))
            }
            onChange={(val) => setCfg({ ...cfg, intensity: val / 100 })}
            step={1}
            disabled={disabled || cfg.mode === 'ylioluma2'}
          />

          {showCorrectionSwitch && (
            <SettingSwitch
              checked={cfg.useDiffusionCorrection ?? true}
              onCheckedChange={(value) =>
                setCfg({ ...cfg, useDiffusionCorrection: value })
              }
              disabled={disabled}
              label={<Trans>Correction diffusion (anti-bavure)</Trans>}
            />
          )}

          {showOrderedCorrectionSwitch && (
            <SettingSwitch
              checked={cfg.useOrderedCorrection ?? true}
              onCheckedChange={(value) =>
                setCfg({ ...cfg, useOrderedCorrection: value })
              }
              disabled={disabled}
              label={
                <Trans>
                  Correction ordonnée (amplitude adaptative + skip exact)
                </Trans>
              }
            />
          )}

          {showWidePixelsSwitch && (
            <SettingSwitch
              checked={cfg.widePixels ?? false}
              onCheckedChange={(value) => setCfg({ ...cfg, widePixels: value })}
              disabled={disabled}
              label={<Trans>Pixels larges</Trans>}
            />
          )}

          {showDitheringOnlySettings && (
            <>
              <SettingSwitch
                checked={denoise}
                onCheckedChange={setDenoise}
                disabled={disabled}
                label={<Trans>Débruitage avant tramage</Trans>}
              />
              <SettingSwitch
                checked={cfg.keepHue ?? false}
                onCheckedChange={(value) => setCfg({ ...cfg, keepHue: value })}
                disabled={disabled}
                label={<Trans>Garder la teinte</Trans>}
              />
              <PixsaurSlider
                label={<Trans>Atténuation sur les contours</Trans>}
                min={0}
                max={100}
                value={toSliderValue(cfg.edgeAttenuation ?? 0)}
                defaultValue={toSliderValue(
                  NEW_PROJECT_DITHERING.edgeAttenuation
                )}
                onChange={(val) =>
                  setCfg({ ...cfg, edgeAttenuation: val / 100 })
                }
                step={1}
                disabled={disabled}
              />
              <PixsaurSlider
                label={<Trans>Seuil de contraste</Trans>}
                min={0}
                max={100}
                value={toSliderValue(cfg.contrastThreshold ?? 1)}
                defaultValue={toSliderValue(
                  NEW_PROJECT_DITHERING.contrastThreshold
                )}
                // The top of the slider means no threshold, as in an old session.
                onChange={(val) =>
                  setCfg({
                    ...cfg,
                    contrastThreshold: val === 100 ? undefined : val / 100
                  })
                }
                step={1}
                disabled={disabled}
              />
            </>
          )}
        </Flex>
      </Flex>
    </>
  )
}

function toSliderValue(value: number): number {
  return Math.round(value * 100)
}

type SettingSwitchProps = Readonly<{
  checked: boolean
  onCheckedChange: (value: boolean) => void
  disabled: boolean
  label: ReactNode
}>

function SettingSwitch({
  checked,
  onCheckedChange,
  disabled,
  label
}: SettingSwitchProps) {
  const id = useId()
  return (
    <Flex
      direction='row'
      gap='0.5rem'
      align='center'
      style={{ marginBottom: 'var(--spacing-md)' }}
    >
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        id={id}
      />
      <label htmlFor={id}>{label}</label>
    </Flex>
  )
}
