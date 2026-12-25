import type { Mm } from './types'

export type Unit = 'cm' | 'ft'

const MM_PER_INCH = 25.4

const trim = (n: number, places: number) => String(Number(n.toFixed(places)))

export function formatLength(mm: Mm, unit: Unit): string {
  if (unit === 'cm') return `${trim(mm / 10, 1)} cm`
  const inches = Math.round((mm / MM_PER_INCH) * 2) / 2
  if (Math.abs(inches) < 36) return `${trim(inches, 1)}″`
  const feet = Math.trunc(inches / 12)
  const rest = Math.abs(inches - feet * 12)
  return rest === 0 ? `${feet}′` : `${feet}′ ${trim(rest, 1)}″`
}

/**
 * Reads what a person might type: "120", "120cm", "1.2m", "4'", "4' 6\"", "4ft 6in".
 * A bare number means centimetres, or `bareImperial` when working in feet and inches.
 */
export function parseLength(text: string, unit: Unit, bareImperial: 'ft' | 'in' = 'in'): Mm | null {
  const s = text
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/[′’]/g, "'")
    .replace(/[″”]|''/g, '"')
  const num = '(\\d+(?:\\.\\d+)?|\\.\\d+)'

  const metric = s.match(new RegExp(`^${num}\\s*(mm|cm|m)$`))
  if (metric) return Number(metric[1]) * { mm: 1, cm: 10, m: 1000 }[metric[2] as 'mm' | 'cm' | 'm']

  const imperial = s.match(
    new RegExp(`^(?:${num}\\s*(?:'|ft|feet|foot))?\\s*(?:${num}\\s*(?:"|in|inch|inches)?)?$`),
  )
  const hasFeet = imperial?.[1] !== undefined
  const hasInchMark = /("|in|inch|inches)$/.test(s)
  if (imperial && (hasFeet || (hasInchMark && imperial[2] !== undefined))) {
    return (Number(imperial[1] ?? 0) * 12 + Number(imperial[2] ?? 0)) * MM_PER_INCH
  }

  const bare = s.match(new RegExp(`^${num}$`))
  if (!bare) return null
  const n = Number(bare[1])
  if (unit === 'cm') return n * 10
  return n * MM_PER_INCH * (bareImperial === 'ft' ? 12 : 1)
}
