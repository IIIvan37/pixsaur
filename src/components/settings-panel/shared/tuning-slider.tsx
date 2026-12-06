/**
 * Slider for a tuning parameter: label, current value and ↺ on one header
 * line, with an optional description below.
 */

import PixsaurSlider, { SliderResetButton } from '@/components/ui/slider'
import styles from '../tabs/tab.module.css'

interface TuningSliderProps {
  readonly label: string
  readonly value: number
  readonly onChange: (value: number) => void
  readonly min: number
  readonly max: number
  readonly step: number
  readonly defaultValue: number
  readonly format?: (value: number) => string
  readonly description?: string
  /** Accessible name of the ↺; the generic reset message when omitted. */
  readonly resetTitle?: string
}

export function TuningSlider({
  label,
  value,
  onChange,
  min,
  max,
  step,
  defaultValue,
  format = (v) => v.toFixed(2),
  description,
  resetTitle
}: TuningSliderProps) {
  return (
    <div className={styles.tuningRow}>
      <div className={styles.tuningHeader}>
        <span className={styles.tuningLabel}>{label}</span>
        <div className={styles.tuningValue}>
          <span className={styles.currentValue}>{format(value)}</span>
          <SliderResetButton
            value={value}
            defaultValue={defaultValue}
            onReset={onChange}
            label={resetTitle}
          />
        </div>
      </div>
      <PixsaurSlider
        min={min}
        max={max}
        value={value}
        step={step}
        onChange={onChange}
        hideLabel
        showTooltip={false}
      />
      {description && <div className={styles.description}>{description}</div>}
    </div>
  )
}
