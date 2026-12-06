import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithI18n } from '@/test-utils'
import { TuningSlider } from './tuning-slider'

const resetName = /réinitialiser à la valeur par défaut/i

function renderSlider(props: { value: number; resetTitle?: string }) {
  const onChange = vi.fn()
  renderWithI18n(
    <TuningSlider
      label='Diversité'
      min={0}
      max={100}
      step={1}
      defaultValue={50}
      onChange={onChange}
      {...props}
    />
  )
  return onChange
}

describe('TuningSlider', () => {
  it('names the reset button for assistive technology', () => {
    renderSlider({ value: 20 })

    expect(screen.getByRole('button', { name: resetName })).toBeVisible()
  })

  it('names the reset button with the title it is given', () => {
    renderSlider({ value: 20, resetTitle: 'Réinitialiser à 50' })

    expect(
      screen.getByRole('button', { name: /réinitialiser à 50/i })
    ).toBeVisible()
  })

  it('sets the default value back when the user clicks reset', async () => {
    const user = userEvent.setup()
    const onChange = renderSlider({ value: 20 })

    await user.click(screen.getByRole('button', { name: resetName }))

    expect(onChange).toHaveBeenCalledWith(50)
  })

  it('shows no reset button when the value is the default', () => {
    renderSlider({ value: 50 })

    expect(screen.queryByRole('button', { name: resetName })).toBeNull()
  })
})
