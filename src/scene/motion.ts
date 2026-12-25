import type { WallId } from '../domain/types'

/**
 * Per-frame values shared between scene parts. They change many times a second,
 * so they live outside React state.
 */
export const live = {
  /** How open each curtain is at this instant, as opposed to where it is heading. */
  open: new Map<string, number>(),
  /** Walls the camera is behind, which are faded out of the way. */
  hidden: { back: false, right: false, front: false, left: false } as Record<WallId, boolean>,
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Frames can be far apart when nothing was moving, so never integrate a long gap. */
export const step = (delta: number) => Math.min(delta, 1 / 20)

/** Metres, from the domain's millimetres. */
export const m = (mm: number) => mm / 1000
