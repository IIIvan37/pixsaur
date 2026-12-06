import { msg } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import styles from './slider.module.css'

type SliderResetButtonProps = Readonly<{
  value: number
  defaultValue: number
  onReset: (defaultValue: number) => void
  disabled?: boolean
  /** Accessible name; the generic reset message when omitted. */
  label?: string
}>

/** The ↺ of a slider: shown only while the value differs from its default. */
export function SliderResetButton({
  value,
  defaultValue,
  onReset,
  disabled = false,
  label
}: SliderResetButtonProps) {
  const { _ } = useLingui()
  if (value === defaultValue) return null
  const name = label ?? _(msg`Réinitialiser à la valeur par défaut`)
  return (
    <button
      type='button'
      className={styles.resetButton}
      onClick={() => onReset(defaultValue)}
      disabled={disabled}
      aria-label={name}
      title={name}
    >
      ↺
    </button>
  )
}
