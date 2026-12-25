import { useEffect, useId, useState, type ReactNode } from 'react'
import type { Mm } from '../domain/types'
import { formatLength, parseLength } from '../domain/units'
import { clamp } from '../domain/windows'
import { useStore } from '../store'

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <header>
        <h2>{title}</h2>
        {aside && <span className="aside">{aside}</span>}
      </header>
      {children}
    </section>
  )
}

interface LengthFieldProps {
  label: string
  value: Mm
  min: Mm
  max: Mm
  onChange: (mm: Mm) => void
  /** Why the value is lower than the one asked for. */
  limitedBy?: string | null
  /** What a bare number means in feet and inches. */
  bare?: 'ft' | 'in'
}

/** A slider for exploring paired with a text box for exact measurements. */
export function LengthField({ label, value, min, max, onChange, limitedBy, bare = 'in' }: LengthFieldProps) {
  const unit = useStore((s) => s.unit)
  const id = useId()
  const shown = formatLength(value, unit)
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [wasClamped, setWasClamped] = useState(false)

  useEffect(() => {
    setDraft(null)
    setError(false)
  }, [shown])

  const commit = () => {
    if (draft === null) return
    if (draft.trim() === shown) {
      setDraft(null)
      setError(false)
      return
    }
    const mm = parseLength(draft, unit, bare)
    if (mm === null) return setError(true)
    setWasClamped(mm < min - 0.5 || mm > max + 0.5)
    setError(false)
    setDraft(null)
    onChange(clamp(mm, min, max))
  }

  const range = `${formatLength(min, unit)} to ${formatLength(max, unit)}`
  const hint = error
    ? `Enter a length, such as ${unit === 'cm' ? '120 or 1.2 m' : '4′ 6″'}`
    : limitedBy
      ? `Limited to ${shown} by ${limitedBy}`
      : wasClamped
        ? `Must be ${range}`
        : null

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="length"
        type="text"
        inputMode={unit === 'cm' ? 'decimal' : 'text'}
        autoComplete="off"
        value={draft ?? shown}
        aria-invalid={error}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setDraft(null)
        }}
      />
      <input
        type="range"
        aria-label={label}
        aria-valuetext={shown}
        min={min}
        max={max}
        step={unit === 'cm' ? 10 : 12.7}
        value={value}
        style={{ '--fill': `${((clamp(value, min, max) - min) / Math.max(1, max - min)) * 100}%` } as React.CSSProperties}
        onChange={(e) => {
          setWasClamped(false)
          onChange(Number(e.target.value))
        }}
      />
      {hint && (
        <p id={`${id}-hint`} className={error ? 'hint error' : 'hint'} role="status">
          {hint}
        </p>
      )}
    </div>
  )
}

interface ChoiceProps<T extends string | number> {
  label: string
  hideLabel?: boolean
  value: T
  options: readonly { value: T; name: string; detail?: string; disabled?: boolean }[]
  onChange: (value: T) => void
  columns?: number
}

export function Choice<T extends string | number>({ label, hideLabel, value, options, onChange, columns }: ChoiceProps<T>) {
  const name = useId()
  return (
    <fieldset className="choice">
      <legend className={hideLabel ? 'sr' : undefined}>{label}</legend>
      <div className="segments" style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, 1fr)` }}>
        {options.map((o) => (
          <label key={o.value} className={o.disabled ? 'disabled' : undefined}>
            <input
              type="radio"
              name={name}
              checked={o.value === value}
              disabled={o.disabled}
              onChange={() => onChange(o.value)}
            />
            <span>
              {o.name}
              {o.detail && <small>{o.detail}</small>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

interface SwatchProps<T extends string> {
  label: string
  value: T
  options: readonly { value: T; name: string; hex: string }[]
  onChange: (value: T) => void
}

export function Swatches<T extends string>({ label, value, options, onChange }: SwatchProps<T>) {
  const name = useId()
  return (
    <fieldset className="choice">
      <legend>
        {label} <b>{options.find((o) => o.value === value)?.name}</b>
      </legend>
      <div className="swatches">
        {options.map((o) => (
          <label key={o.value} title={o.name}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span style={{ background: o.hex }} />
            <span className="sr">{o.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function OpenSlider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const percent = Math.round(value * 100)
  return (
    <label className="open-slider">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={percent}
        aria-valuetext={`${percent}% open`}
        style={{ '--fill': `${percent}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
      />
      <output>{percent}%</output>
    </label>
  )
}
