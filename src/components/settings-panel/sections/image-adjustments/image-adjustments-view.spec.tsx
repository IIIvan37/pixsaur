import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test-utils'
import { ImageAdjustmentsView } from './image-adjustments-view'

const mockValues = {
  red: 1,
  green: 1,
  blue: 1,
  brightness: 1,
  contrast: 1,
  saturation: 1,
  hue: 0,
  vibrance: 0,
  temperature: 0,
  tint: 0,
  gamma: 1,
  exposure: 0,
  highlights: 0,
  shadows: 0,
  posterization: 256,
  median: 0,
  sharpen: 0,
  blur: 0,
  edges: 0,
  chromaKeyEnabled: 0,
  chromaKeyTolerance: 30
}

const RESET = /réinitialiser à la valeur par défaut/i

describe('ImageAdjustmentsView', () => {
  it('renders all adjustment sections', () => {
    const mockOnValueChange = vi.fn()
    const mockOnReset = vi.fn()

    renderWithProviders(
      <ImageAdjustmentsView
        disabled={false}
        values={mockValues}
        onValueChange={mockOnValueChange}
        onReset={mockOnReset}
        activePresetId={null}
        onApplyPreset={vi.fn()}
      />
    )

    expect(screen.getByText('Canaux RGB')).toBeInTheDocument()
    expect(screen.getByText('Couleur & Température')).toBeInTheDocument()
    expect(screen.getByText('Exposition & Tonalité')).toBeInTheDocument()
    expect(screen.getByText('Effets')).toBeInTheDocument()
  })

  it('renders reset button', () => {
    const mockOnValueChange = vi.fn()
    const mockOnReset = vi.fn()

    renderWithProviders(
      <ImageAdjustmentsView
        disabled={false}
        values={mockValues}
        onValueChange={mockOnValueChange}
        onReset={mockOnReset}
        activePresetId={null}
        onApplyPreset={vi.fn()}
      />
    )

    expect(screen.getByText('Réinitialiser')).toBeInTheDocument()
  })

  it('disables controls when disabled prop is true', () => {
    const mockOnValueChange = vi.fn()
    const mockOnReset = vi.fn()

    renderWithProviders(
      <ImageAdjustmentsView
        disabled={true}
        values={mockValues}
        onValueChange={mockOnValueChange}
        onReset={mockOnReset}
        activePresetId={null}
        onApplyPreset={vi.fn()}
      />
    )

    const resetButton = screen.getByText('Réinitialiser')
    expect(resetButton).toBeDisabled()
  })

  it('expands RGB section and shows sliders', async () => {
    const mockOnValueChange = vi.fn()
    const mockOnReset = vi.fn()

    renderWithProviders(
      <ImageAdjustmentsView
        disabled={false}
        values={mockValues}
        onValueChange={mockOnValueChange}
        onReset={mockOnReset}
        activePresetId={null}
        onApplyPreset={vi.fn()}
      />
    )

    const rgbSection = screen.getByText('Canaux RGB')
    const button = rgbSection.closest('button')
    await userEvent.click(button!)

    expect(screen.getByText('Rouge')).toBeInTheDocument()
    expect(screen.getByText('Vert')).toBeInTheDocument()
    expect(screen.getByText('Bleu')).toBeInTheDocument()
  })

  it('expands color section and shows sliders', async () => {
    const mockOnValueChange = vi.fn()
    const mockOnReset = vi.fn()

    renderWithProviders(
      <ImageAdjustmentsView
        disabled={false}
        values={mockValues}
        onValueChange={mockOnValueChange}
        onReset={mockOnReset}
        activePresetId={null}
        onApplyPreset={vi.fn()}
      />
    )

    const colorSection = screen.getByText('Couleur & Température')
    const button = colorSection.closest('button')
    await userEvent.click(button!)

    expect(screen.getByText('Température')).toBeInTheDocument()
    expect(screen.getByText('Teinte colorée')).toBeInTheDocument()
    expect(screen.getByText('Vibrance')).toBeInTheDocument()
    expect(screen.getByText('Saturation')).toBeInTheDocument()
    expect(screen.getByText('Teinte')).toBeInTheDocument()
  })

  it('expands exposure section and shows sliders', async () => {
    const mockOnValueChange = vi.fn()
    const mockOnReset = vi.fn()

    renderWithProviders(
      <ImageAdjustmentsView
        disabled={false}
        values={mockValues}
        onValueChange={mockOnValueChange}
        onReset={mockOnReset}
        activePresetId={null}
        onApplyPreset={vi.fn()}
      />
    )

    const exposureSection = screen.getByText('Exposition & Tonalité')
    const button = exposureSection.closest('button')
    await userEvent.click(button!)

    expect(screen.getByText('Exposition')).toBeInTheDocument()
    expect(screen.getByText('Luminosité')).toBeInTheDocument()
    expect(screen.getByText('Contraste')).toBeInTheDocument()
    expect(screen.getByText('Hautes lumières')).toBeInTheDocument()
    expect(screen.getByText('Ombres')).toBeInTheDocument()
    expect(screen.getByText('Gamma')).toBeInTheDocument()
  })

  it('expands effects section and shows sliders', async () => {
    const mockOnValueChange = vi.fn()
    const mockOnReset = vi.fn()

    renderWithProviders(
      <ImageAdjustmentsView
        disabled={false}
        values={mockValues}
        onValueChange={mockOnValueChange}
        onReset={mockOnReset}
        activePresetId={null}
        onApplyPreset={vi.fn()}
      />
    )

    const effectsSection = screen.getByText('Effets')
    const button = effectsSection.closest('button')
    await userEvent.click(button!)

    expect(screen.getByText('Posterisation')).toBeInTheDocument()
  })

  it('calls onReset when reset button is clicked', async () => {
    const mockOnValueChange = vi.fn()
    const mockOnReset = vi.fn()

    renderWithProviders(
      <ImageAdjustmentsView
        disabled={false}
        values={mockValues}
        onValueChange={mockOnValueChange}
        onReset={mockOnReset}
        activePresetId={null}
        onApplyPreset={vi.fn()}
      />
    )

    const resetButton = screen.getByText('Réinitialiser')
    await userEvent.click(resetButton)

    expect(mockOnReset).toHaveBeenCalledTimes(1)
  })

  it('sets a changed adjustment back to its neutral value', async () => {
    const mockOnValueChange = vi.fn()

    renderWithProviders(
      <ImageAdjustmentsView
        disabled={false}
        values={{ ...mockValues, gamma: 1.5 }}
        onValueChange={mockOnValueChange}
        onReset={vi.fn()}
        activePresetId={null}
        onApplyPreset={vi.fn()}
      />
    )

    const exposureSection = screen.getByText('Exposition & Tonalité')
    await userEvent.click(exposureSection.closest('button')!)
    await userEvent.click(screen.getByRole('button', { name: RESET }))

    expect(mockOnValueChange).toHaveBeenCalledWith('gamma', 1)
  })

  it('shows no reset button at the neutral values', async () => {
    renderWithProviders(
      <ImageAdjustmentsView
        disabled={false}
        values={mockValues}
        onValueChange={vi.fn()}
        onReset={vi.fn()}
        activePresetId='neutral'
        onApplyPreset={vi.fn()}
      />
    )

    for (const title of [
      'Canaux RGB',
      'Couleur & Température',
      'Exposition & Tonalité',
      'Effets'
    ]) {
      await userEvent.click(screen.getByText(title).closest('button')!)
    }

    expect(screen.queryByRole('button', { name: RESET })).toBeNull()
  })
})
