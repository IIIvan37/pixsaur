import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createStore } from 'jotai'
import {
  denoiseAtom,
  ditheringAtom,
  egxEnabledAtom,
  modeREnabledAtom,
  pixelModeAtom,
  setDitheringAtom
} from '@/app/store/config/config'
import { rasterChangesAtom, rasterEnabledAtom } from '@/app/store/raster/raster'
import type { DitheringConfig } from '@/libs/pixsaur-color/src'
import { renderWithProviders } from '@/test-utils'
import { DitheringControls } from './dithering-controls'

const WIDE_PIXELS = { name: /pixels larges/i }

function seedStore(pixelMode: 0 | 1 | 2, dithering?: Partial<DitheringConfig>) {
  const store = createStore()
  store.set(pixelModeAtom, pixelMode)
  if (dithering) store.set(setDitheringAtom, dithering)
  return store
}

function renderControls(store: ReturnType<typeof createStore>) {
  renderWithProviders(<DitheringControls />, { store })
  return store
}

describe('DitheringControls — wide pixels', () => {
  // EGX and Mode R flags persist in localStorage.
  afterEach(() => localStorage.clear())

  it('offers the switch in mode 0', () => {
    renderControls(seedStore(0))

    expect(screen.getByRole('switch', WIDE_PIXELS)).toBeInTheDocument()
  })

  it('hides the switch in mode 1', () => {
    renderControls(seedStore(1))

    expect(screen.queryByRole('switch', WIDE_PIXELS)).not.toBeInTheDocument()
  })

  it('hides the switch for a dithering it does not change', () => {
    renderControls(seedStore(0, { mode: 'blueNoise' }))

    expect(screen.queryByRole('switch', WIDE_PIXELS)).not.toBeInTheDocument()
  })

  it.each([
    ['EGX', egxEnabledAtom],
    ['Mode R', modeREnabledAtom]
  ])('hides the switch with %s on', (_, featureAtom) => {
    const store = seedStore(0)
    store.set(featureAtom, true)

    renderControls(store)

    expect(screen.queryByRole('switch', WIDE_PIXELS)).not.toBeInTheDocument()
  })

  it('keeps the switch once rasters carry a change', () => {
    const store = seedStore(0)
    store.set(rasterEnabledAtom, true)
    store.set(rasterChangesAtom, [
      { id: 'r1', line: 10, inkIndex: 0, color: [255, 0, 0] }
    ])

    renderControls(store)

    expect(screen.getByRole('switch', WIDE_PIXELS)).toBeInTheDocument()
  })

  it('turns wide pixels off', async () => {
    const store = renderControls(seedStore(0))

    await userEvent.click(screen.getByRole('switch', WIDE_PIXELS))

    expect(store.get(ditheringAtom).widePixels).toBe(false)
  })
})

describe('DitheringControls — denoise', () => {
  const DENOISE = { name: /débruitage/i }

  afterEach(() => localStorage.clear())

  it('offers the switch whatever the mode', () => {
    renderControls(seedStore(1))

    expect(screen.getByRole('switch', DENOISE)).toBeInTheDocument()
  })

  it('keeps the switch once rasters carry a change', () => {
    const store = seedStore(0)
    store.set(rasterEnabledAtom, true)
    store.set(rasterChangesAtom, [
      { id: 'r1', line: 10, inkIndex: 0, color: [255, 0, 0] }
    ])

    renderControls(store)

    expect(screen.getByRole('switch', DENOISE)).toBeInTheDocument()
  })

  it.each([
    ['mode none', { mode: 'none' as const }],
    ['intensity 0', { intensity: 0 }]
  ])('hides the switch with dithering off (%s)', (_, dithering) => {
    renderControls(seedStore(1, dithering))

    expect(screen.queryByRole('switch', DENOISE)).not.toBeInTheDocument()
  })

  it('turns the denoise off', async () => {
    const store = renderControls(seedStore(1))

    await userEvent.click(screen.getByRole('switch', DENOISE))

    expect(store.get(denoiseAtom)).toBe(false)
  })
})

describe('DitheringControls — keep the hue', () => {
  const KEEP_HUE = { name: /garder la teinte/i }

  it('offers the switch whatever the mode', () => {
    renderControls(seedStore(1))

    expect(screen.getByRole('switch', KEEP_HUE)).toBeInTheDocument()
  })

  it('hides the switch with dithering off', () => {
    renderControls(seedStore(1, { mode: 'none' }))

    expect(screen.queryByRole('switch', KEEP_HUE)).not.toBeInTheDocument()
  })

  it('turns the rule off', async () => {
    const store = renderControls(seedStore(1))

    await userEvent.click(screen.getByRole('switch', KEEP_HUE))

    expect(store.get(ditheringAtom).keepHue).toBe(false)
  })
})

describe('DitheringControls — edge attenuation', () => {
  const EDGE_ATTENUATION = { name: /atténuation sur les contours/i }

  it('offers the slider whatever the mode', () => {
    renderControls(seedStore(1))

    expect(screen.getByRole('slider', EDGE_ATTENUATION)).toBeInTheDocument()
  })

  it.each([
    ['mode none', { mode: 'none' as const }],
    ['intensity 0', { intensity: 0 }]
  ])('hides the slider with dithering off (%s)', (_, dithering) => {
    renderControls(seedStore(1, dithering))

    expect(
      screen.queryByRole('slider', EDGE_ATTENUATION)
    ).not.toBeInTheDocument()
  })

  it('sets the attenuation', async () => {
    const store = renderControls(seedStore(1, { edgeAttenuation: 0 }))

    await userEvent.type(screen.getByRole('slider', EDGE_ATTENUATION), '{End}')

    expect(store.get(ditheringAtom).edgeAttenuation).toBe(1)
  })
})

describe('DitheringControls — contrast threshold', () => {
  const CONTRAST_THRESHOLD = { name: /seuil de contraste/i }

  it('hides the slider with dithering off', () => {
    renderControls(seedStore(1, { mode: 'none' }))

    expect(
      screen.queryByRole('slider', CONTRAST_THRESHOLD)
    ).not.toBeInTheDocument()
  })

  it('shows no threshold as the top of the slider', () => {
    renderControls(seedStore(1, { contrastThreshold: undefined }))

    expect(screen.getByRole('slider', CONTRAST_THRESHOLD)).toHaveAttribute(
      'aria-valuenow',
      '100'
    )
  })

  it('sets the threshold', async () => {
    const store = renderControls(seedStore(1))

    await userEvent.type(
      screen.getByRole('slider', CONTRAST_THRESHOLD),
      '{Home}'
    )

    expect(store.get(ditheringAtom).contrastThreshold).toBe(0)
  })

  it('drops the threshold at the top of the slider', async () => {
    const store = renderControls(seedStore(1, { contrastThreshold: 0.3 }))

    await userEvent.type(
      screen.getByRole('slider', CONTRAST_THRESHOLD),
      '{End}'
    )

    expect(store.get(ditheringAtom).contrastThreshold).toBeUndefined()
  })
})

describe('DitheringControls — reset to the new project values', () => {
  const RESET = { name: /réinitialiser à la valeur par défaut/i }

  it('shows no reset button on a new project', () => {
    renderControls(seedStore(0))

    expect(screen.queryByRole('button', RESET)).toBeNull()
  })

  it('sets the intensity back to the default of the mode', async () => {
    const store = renderControls(
      seedStore(0, { mode: 'bayer4x4', intensity: 0.6 })
    )

    await userEvent.click(screen.getByRole('button', RESET))

    expect(store.get(ditheringAtom).intensity).toBe(0.25)
  })

  it('sets the edge attenuation back to its new project value', async () => {
    const store = renderControls(seedStore(0, { edgeAttenuation: 0.9 }))

    await userEvent.click(screen.getByRole('button', RESET))

    expect(store.get(ditheringAtom).edgeAttenuation).toBe(0.5)
  })

  it('gives an old session without threshold the new project threshold', async () => {
    const store = renderControls(seedStore(0, { contrastThreshold: undefined }))

    await userEvent.click(screen.getByRole('button', RESET))

    expect(store.get(ditheringAtom).contrastThreshold).toBe(0.3)
  })
})
