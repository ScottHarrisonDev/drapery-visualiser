import type { Mm } from './types'

/**
 * An eyelet panel seen from above is a run of identical waves. Each wave is a
 * "sine-generated curve", whose direction swings by ±omega as you walk along the
 * fabric. It keeps the fabric's true length at any openness, so a panel never
 * appears to stretch, and it packs into realistic rounded loops when stacked.
 */

/** Two eyelets per wave, about 12 cm apart when laid flat. */
const FLAT_WAVE: Mm = 240
const MIN_WAVES = 2

/** How little rail a fully stacked panel takes up, as a share of its flat width. */
const STACK_RATIO = { 'semi-transparent': 0.13, blackout: 0.17 } as const

/** Beyond this swing neighbouring loops would pass through each other. */
const MAX_OMEGA = 2.18

export const waveCount = (panelWidth: Mm) =>
  Math.max(MIN_WAVES, Math.round(panelWidth / FLAT_WAVE))

export const stackWidth = (panelWidth: Mm, opacity: keyof typeof STACK_RATIO): Mm =>
  panelWidth * STACK_RATIO[opacity]

/** Hung width over flat width for a given swing (the Bessel function J0). */
function hungRatio(omega: number): number {
  const steps = 32
  let sum = 0
  for (let i = 0; i < steps; i++) sum += Math.cos(omega * Math.sin((Math.PI * (i + 0.5)) / steps))
  return sum / steps
}

/** The swing that makes fabric of a given flat width hang in a given space. */
export function solveOmega(ratio: number): number {
  if (ratio >= 1) return 0
  let lo = 0
  let hi = MAX_OMEGA
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (hungRatio(mid) > ratio) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export interface FoldLine {
  /** Distance along the rail from the panel's fixed edge. */
  x: Float32Array
  /** Distance in front of (positive) or behind (negative) the rail. */
  z: Float32Array
}

export const SEGMENTS_PER_WAVE = 16

/** Points along the fabric, evenly spaced along its flat width. */
export function foldLine(panelWidth: Mm, hungWidth: Mm, out?: FoldLine): FoldLine {
  const waves = waveCount(panelWidth)
  const n = waves * SEGMENTS_PER_WAVE
  const line = out ?? { x: new Float32Array(n + 1), z: new Float32Array(n + 1) }
  const omega = solveOmega(hungWidth / panelWidth)
  const ds = panelWidth / n

  // Start and finish on a crest nearest the wall, as a real panel's edges do.
  const angle = (i: number) => omega * Math.sin((2 * Math.PI * i) / SEGMENTS_PER_WAVE)
  let x = 0
  let z = 0
  let minZ = 0
  let maxZ = 0
  line.x[0] = 0
  line.z[0] = 0
  for (let i = 0; i < n; i++) {
    const a = angle(i + 0.5)
    x += Math.cos(a) * ds
    z += Math.sin(a) * ds
    line.x[i + 1] = x
    line.z[i + 1] = z
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  const mid = (minZ + maxZ) / 2
  for (let i = 0; i <= n; i++) line.z[i] -= mid
  return line
}
