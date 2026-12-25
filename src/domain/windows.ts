import { WALLS, WALL_NAMES, type Mm, type Room, type WallId, type Window, type WindowStyle } from './types'

export const ROOM_LIMITS = {
  width: [1500, 12000],
  depth: [1500, 12000],
  height: [2000, 4000],
} as const

export const MAX_WINDOWS_PER_WALL = 4
export const MIN_WINDOW_WIDTH = 250
export const MIN_WINDOW_HEIGHT = 300
/** Clear wall kept beside each corner, between windows, and above each window. */
export const CORNER_MARGIN = 100
export const WINDOW_GAP = 100
export const TOP_MARGIN = 60

export const WINDOW_STYLES: Record<
  WindowStyle,
  { name: string; width: Mm; height: Mm; sill: Mm }
> = {
  casement: { name: 'Casement', width: 1200, height: 1200, sill: 900 },
  sash: { name: 'Sash', width: 900, height: 1500, sill: 600 },
  patio: { name: 'Patio door', width: 1800, height: 2100, sill: 0 },
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export const wallLength = (room: Room, wall: WallId): Mm =>
  wall === 'back' || wall === 'front' ? room.width : room.depth

/** The wall that meets the left or right end of this one. */
export function adjacentWall(wall: WallId, side: 'left' | 'right'): WallId {
  const i = WALLS.indexOf(wall)
  return WALLS[(i + (side === 'right' ? 1 : 3)) % 4]
}

export const windowsOnWall = (windows: Window[], wall: WallId): Window[] =>
  windows.filter((w) => w.wall === wall).sort((a, b) => a.x - b.x)

export interface WindowAdjustment {
  windowId: string
  message: string
}

/** Shares `available` between widths, shrinking the widest first and respecting the minimum. */
function shrinkToFit(widths: Mm[], available: Mm): Mm[] {
  const total = widths.reduce((a, b) => a + b, 0)
  if (total <= available) return widths
  const result = [...widths]
  const flexible = new Set(widths.keys())
  let left = available
  for (;;) {
    const sum = [...flexible].reduce((a, i) => a + widths[i], 0)
    const scale = left / sum
    const tooSmall = [...flexible].filter((i) => widths[i] * scale < MIN_WINDOW_WIDTH)
    if (tooSmall.length === 0) {
      for (const i of flexible) result[i] = widths[i] * scale
      return result
    }
    for (const i of tooSmall) {
      result[i] = MIN_WINDOW_WIDTH
      left -= MIN_WINDOW_WIDTH
      flexible.delete(i)
    }
    if (flexible.size === 0) return result
  }
}

/**
 * Fits windows into the room as it is now: slide first, shrink only if sliding is not enough.
 * The windows passed in are left alone, so enlarging the room again brings back the originals.
 */
export function fitWindows(
  room: Room,
  windows: Window[],
): { windows: Window[]; adjustments: WindowAdjustment[] } {
  const fitted = new Map<string, Window>()
  const adjustments: WindowAdjustment[] = []
  const maxTop = room.height - TOP_MARGIN

  for (const wall of WALLS) {
    const row = windowsOnWall(windows, wall)
    if (row.length === 0) continue
    const start = CORNER_MARGIN
    const end = wallLength(room, wall) - CORNER_MARGIN
    const widths = shrinkToFit(
      row.map((w) => w.width),
      end - start - WINDOW_GAP * (row.length - 1),
    )

    const xs = row.map((w) => w.x)
    let limit = end
    for (let i = row.length - 1; i >= 0; i--) {
      xs[i] = Math.min(xs[i], limit - widths[i])
      limit = xs[i] - WINDOW_GAP
    }
    let from: number = start
    for (let i = 0; i < row.length; i++) {
      xs[i] = Math.max(xs[i], from)
      from = xs[i] + widths[i] + WINDOW_GAP
    }

    row.forEach((w, i) => {
      const height = Math.min(w.height, maxTop)
      const sill = Math.min(w.sill, maxTop - height)
      const next = { ...w, x: xs[i], width: widths[i], height, sill }
      fitted.set(w.id, next)
      const shrunk = w.width - next.width > 0.5 || w.height - next.height > 0.5
      const moved = Math.abs(w.x - next.x) > 0.5 || w.sill - next.sill > 0.5
      if (shrunk || moved) {
        const name = windowName(w, row)
        const verb = shrunk && moved ? 'moved and shrunk' : shrunk ? 'shrunk' : 'moved'
        adjustments.push({ windowId: w.id, message: `${name} ${verb} to fit the room` })
      }
    })
  }
  return { windows: windows.map((w) => fitted.get(w.id)!), adjustments }
}

/** "Casement, back wall", numbered when that wall has more than one of the same style. */
export function windowName(window: Window, windows: Window[]): string {
  const same = windowsOnWall(windows, window.wall).filter((w) => w.style === window.style)
  const number = same.length > 1 ? ` ${same.findIndex((w) => w.id === window.id) + 1}` : ''
  return `${WINDOW_STYLES[window.style].name}${number}, ${WALL_NAMES[window.wall].toLowerCase()}`
}

/** The stretch of wall a window may occupy without touching its neighbours or a corner. */
export function windowBounds(room: Room, windows: Window[], window: Window): [Mm, Mm] {
  const row = windowsOnWall(windows, window.wall)
  const i = row.findIndex((w) => w.id === window.id)
  const before = row[i - 1]
  const after = row[i + 1]
  return [
    before ? before.x + before.width + WINDOW_GAP : CORNER_MARGIN,
    after ? after.x - WINDOW_GAP : wallLength(room, window.wall) - CORNER_MARGIN,
  ]
}

export type WindowPatch = Partial<Pick<Window, 'x' | 'width' | 'height' | 'sill' | 'style'>>

/** Applies an edit, holding the window inside the wall and clear of its neighbours. */
export function editWindow(room: Room, windows: Window[], id: string, patch: WindowPatch): Window[] {
  const current = windows.find((w) => w.id === id)
  if (!current) return windows
  const next = { ...current, ...patch }
  const [lo, hi] = windowBounds(room, windows, current)
  const maxTop = room.height - TOP_MARGIN

  next.width = clamp(next.width, MIN_WINDOW_WIDTH, hi - lo)
  next.x = clamp(next.x, lo, hi - next.width)
  if (patch.height === undefined) {
    next.sill = clamp(next.sill, 0, maxTop - next.height)
  } else {
    next.sill = clamp(next.sill, 0, maxTop - MIN_WINDOW_HEIGHT)
    next.height = clamp(next.height, MIN_WINDOW_HEIGHT, maxTop - next.sill)
  }
  return windows.map((w) => (w.id === id ? next : w))
}

/** Centres a new window in the widest free stretch of wall, or returns null when none is big enough. */
export function placeNewWindow(
  room: Room,
  windows: Window[],
  wall: WallId,
  style: WindowStyle,
  id: string,
): Window | null {
  const row = windowsOnWall(windows, wall)
  if (row.length >= MAX_WINDOWS_PER_WALL) return null
  const length = wallLength(room, wall)
  let best: [Mm, Mm] = [0, 0]
  for (let i = 0; i <= row.length; i++) {
    const lo = i === 0 ? CORNER_MARGIN : row[i - 1].x + row[i - 1].width + WINDOW_GAP
    const hi = i === row.length ? length - CORNER_MARGIN : row[i].x - WINDOW_GAP
    if (hi - lo > best[1] - best[0]) best = [lo, hi]
  }
  const free = best[1] - best[0]
  if (free < MIN_WINDOW_WIDTH) return null
  const preset = WINDOW_STYLES[style]
  const maxTop = room.height - TOP_MARGIN
  const width = Math.min(preset.width, free)
  const height = Math.min(preset.height, maxTop)
  return {
    id,
    wall,
    style,
    width,
    height,
    sill: Math.min(preset.sill, maxTop - height),
    x: best[0] + (free - width) / 2,
  }
}
