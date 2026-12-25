import { stackWidth } from './folds'
import {
  WALLS,
  type Curtain,
  type CurtainSettings,
  type Design,
  type LengthStyle,
  type Mm,
  type Room,
  type WallId,
  type Window,
} from './types'
import {
  adjacentWall,
  clamp,
  fitWindows,
  wallLength,
  windowsOnWall,
  type WindowAdjustment,
} from './windows'

/** Physical details of the pole and heading. */
export const POLE_RADIUS: Mm = 14
export const FINIAL: Mm = 40
/** Pole centre to wall. */
export const PROJECTION: Mm = 80
/** Fabric standing above the centre of the pole. */
export const HEADER: Mm = 45
const CEILING_CLEARANCE: Mm = 10
const SIDE_CLEARANCE: Mm = 10
/** How far a curtain reaches out from its wall, folds included. */
export const REACH: Mm = 150

export const OVERHANG_LIMITS = [0, 800] as const
export const RISE_LIMITS = [0, 1500] as const
export const PANEL_WIDTH_LIMITS = [300, 6000] as const
export const DROP_LIMITS = [300, 4500] as const

const FLOOR_CLEARANCE: Mm = 10
const BELOW_SILL: Mm = 150
const BREAK: Mm = 30
const PUDDLE: Mm = 150

export const FULLNESS_CHOICES = [
  { value: 1.5, name: 'Light' },
  { value: 2, name: 'Standard' },
  { value: 2.5, name: 'Luxe' },
] as const

export const LENGTH_STYLES: { id: LengthStyle; name: string }[] = [
  { id: 'sill', name: 'Sill' },
  { id: 'below-sill', name: 'Below sill' },
  { id: 'floor', name: 'Floor' },
  { id: 'break', name: 'Break' },
  { id: 'puddle', name: 'Puddle' },
  { id: 'custom', name: 'Custom' },
]

export const DEFAULT_SETTINGS: CurtainSettings = {
  overhangLeft: 200,
  overhangRight: 200,
  rise: 150,
  finish: 'black',
  arrangement: 'pair',
  sizing: 'recommend',
  fullness: 2,
  lengthStyle: 'floor',
  panelWidth: 1600,
  drop: 2200,
  colour: 'oatmeal',
  opacity: 'semi-transparent',
}

export interface Limited {
  value: Mm
  /** What stopped the requested value, when something did. */
  limitedBy: string | null
}

export interface ResolvedCurtain {
  curtain: Curtain
  wall: WallId
  windows: Window[]
  overhangLeft: Limited
  overhangRight: Limited
  rise: Limited
  /** Rail ends and height, in wall coordinates. */
  railLeft: Mm
  railRight: Mm
  railWidth: Mm
  railY: Mm
  panelCount: 1 | 2
  panelWidth: Mm
  drop: Mm
  fullness: number
  /** The length style in force, which can differ from the one chosen if the window changed. */
  lengthStyle: LengthStyle
  lengthStyles: LengthStyle[]
  /** Hem height above the floor; negative when there is fabric to spare. */
  hem: Mm
  /** Rail covered by each panel when closed and when open. */
  closedWidth: Mm
  openWidth: Mm
}

export interface ResolvedDesign {
  room: Room
  windows: Window[]
  adjustments: WindowAdjustment[]
  curtains: ResolvedCurtain[]
}

interface Span {
  left: Mm
  right: Mm
}

const limit = (requested: Mm, max: Mm, reason: string): Limited =>
  requested > max + 0.5 ? { value: Math.max(0, max), limitedBy: reason } : { value: requested, limitedBy: null }

const spanOf = (windows: Window[]): Span => ({
  left: windows[0].x,
  right: windows[windows.length - 1].x + windows[windows.length - 1].width,
})

/** Named length styles that make sense for a window with this sill. */
export function availableLengthStyles(sill: Mm): LengthStyle[] {
  return LENGTH_STYLES.map((s) => s.id).filter((id) => {
    if (id === 'sill') return sill > 0
    if (id === 'below-sill') return sill > BELOW_SILL + FLOOR_CLEARANCE
    return true
  })
}

function dropFor(style: LengthStyle, top: Mm, sill: Mm, custom: Mm): Mm {
  switch (style) {
    case 'sill':
      return top - sill
    case 'below-sill':
      return top - sill + BELOW_SILL
    case 'floor':
      return top - FLOOR_CLEARANCE
    case 'break':
      return top + BREAK
    case 'puddle':
      return top + PUDDLE
    case 'custom':
      return custom
  }
}

export function resolveDesign(design: Design): ResolvedDesign {
  const { room } = design
  const { windows, adjustments } = fitWindows(room, design.windows)

  const covered = new Map<string, Window[]>()
  for (const c of design.curtains) {
    const own = windows.filter((w) => c.windowIds.includes(w.id)).sort((a, b) => a.x - b.x)
    if (own.length > 0) covered.set(c.id, own)
  }
  const curtains = design.curtains.filter((c) => covered.has(c.id))
  const curtainOf = (windowId: string) => curtains.find((c) => c.windowIds.includes(windowId))

  /** Would a curtain on this wall come close enough to the corner to meet one on the next wall? */
  const crowdsCorner = (wall: WallId, side: 'left' | 'right') =>
    curtains.some((c) => {
      const own = covered.get(c.id)!
      if (own[0].wall !== wall) return false
      const span = spanOf(own)
      const room_ = side === 'left' ? span.left : wallLength(room, wall) - span.right
      const overhang = side === 'left' ? c.overhangLeft : c.overhangRight
      return room_ - overhang - FINIAL < REACH
    })

  const overhang = (c: Curtain, own: Window[], side: 'left' | 'right'): Limited => {
    const wall = own[0].wall
    const row = windowsOnWall(windows, wall)
    const span = spanOf(own)
    const edge = side === 'left' ? own[0] : own[own.length - 1]
    const neighbour = row[row.findIndex((w) => w.id === edge.id) + (side === 'left' ? -1 : 1)]
    const requested = side === 'left' ? c.overhangLeft : c.overhangRight

    if (neighbour) {
      const gap =
        side === 'left' ? span.left - (neighbour.x + neighbour.width) : neighbour.x - span.right
      const other = curtainOf(neighbour.id)
      if (!other) return limit(requested, gap - FINIAL, 'the next window')
      const free = gap - 2 * FINIAL - SIDE_CLEARANCE
      const otherWants = side === 'left' ? other.overhangRight : other.overhangLeft
      return limit(requested, Math.max(free / 2, free - otherWants), 'the next curtain')
    }

    const toCorner = side === 'left' ? span.left : wallLength(room, wall) - span.right
    const facing = side === 'left' ? 'right' : 'left'
    const shared =
      crowdsCorner(wall, side) && crowdsCorner(adjacentWall(wall, side), facing)
    return shared
      ? limit(requested, toCorner - REACH - FINIAL, 'the curtain around the corner')
      : limit(requested, toCorner - FINIAL - SIDE_CLEARANCE, 'the corner')
  }

  const resolved = curtains.map((c): ResolvedCurtain => {
    const own = covered.get(c.id)!
    const span = spanOf(own)
    const windowTop = Math.max(...own.map((w) => w.sill + w.height))
    const sill = Math.min(...own.map((w) => w.sill))

    const overhangLeft = overhang(c, own, 'left')
    const overhangRight = overhang(c, own, 'right')
    const rise = limit(c.rise, room.height - HEADER - CEILING_CLEARANCE - windowTop, 'the ceiling')

    const railLeft = span.left - overhangLeft.value
    const railRight = span.right + overhangRight.value
    const railWidth = railRight - railLeft
    const railY = windowTop + rise.value
    const top = railY + HEADER

    const panelCount = c.arrangement === 'pair' ? 2 : 1
    const lengthStyles = availableLengthStyles(sill)
    const lengthStyle = lengthStyles.includes(c.lengthStyle) ? c.lengthStyle : 'floor'
    const own_ = c.sizing === 'own'
    const panelWidth = own_
      ? c.panelWidth
      : Math.ceil((c.fullness * railWidth) / panelCount / 10) * 10
    const drop = own_ ? c.drop : dropFor(lengthStyle, top, sill, c.drop)

    const share = railWidth / panelCount
    const closedWidth = Math.min(share, panelWidth)
    return {
      curtain: c,
      wall: own[0].wall,
      windows: own,
      overhangLeft,
      overhangRight,
      rise,
      railLeft,
      railRight,
      railWidth,
      railY,
      panelCount,
      panelWidth,
      drop,
      fullness: (panelWidth * panelCount) / railWidth,
      lengthStyle,
      lengthStyles,
      hem: top - drop,
      closedWidth,
      openWidth: Math.min(stackWidth(panelWidth, c.opacity), closedWidth),
    }
  })

  const order = (r: ResolvedCurtain) => WALLS.indexOf(r.wall) * 1e6 + r.railLeft
  return { room, windows, adjustments, curtains: resolved.sort((a, b) => order(a) - order(b)) }
}

/** The stretch of rail each panel covers when `open` is between 0 (closed) and 1 (open). */
export function panelSpans(r: ResolvedCurtain, open: number): Span[] {
  const width = r.closedWidth + (r.openWidth - r.closedWidth) * clamp(open, 0, 1)
  const left = { left: r.railLeft, right: r.railLeft + width }
  const right = { left: r.railRight - width, right: r.railRight }
  if (r.curtain.arrangement === 'pair') return [left, right]
  return r.curtain.arrangement === 'single-left' ? [left] : [right]
}

export type FitTone = 'good' | 'caution' | 'problem'

export interface Fit {
  width: { tone: FitTone; code: 'gap' | 'flat' | 'good' | 'very-full'; gap: Mm }
  length: {
    tone: FitTone
    code: 'short-of-glass' | 'at-sill' | 'below-sill' | 'above-floor' | 'clears-floor' | 'breaks' | 'puddles'
    amount: Mm
  }
  /** Glass still hidden when fully open, on each side. */
  open: { tone: FitTone; left: Mm; right: Mm }
}

/** An honest reading of how the curtain's size suits the windows. It never blocks a choice. */
export function assessFit(r: ResolvedCurtain): Fit {
  const gap = Math.max(0, r.railWidth - r.panelWidth * r.panelCount)
  const f = r.fullness
  const width: Fit['width'] =
    gap >= 1
      ? { tone: 'problem', code: 'gap', gap }
      : f < 1.495
        ? { tone: 'caution', code: 'flat', gap: 0 }
        : f <= 2.55
          ? { tone: 'good', code: 'good', gap: 0 }
          : { tone: 'caution', code: 'very-full', gap: 0 }

  const sill = Math.min(...r.windows.map((w) => w.sill))
  const { hem } = r
  const length: Fit['length'] =
    sill > 0 && hem > sill + 1
      ? { tone: 'problem', code: 'short-of-glass', amount: hem - sill }
      : hem < -60
        ? { tone: 'good', code: 'puddles', amount: -hem }
        : hem < 0
          ? { tone: 'good', code: 'breaks', amount: -hem }
          : hem <= 20
            ? { tone: 'good', code: 'clears-floor', amount: hem }
            : sill > 0 && sill - hem < 1
              ? { tone: 'good', code: 'at-sill', amount: 0 }
              : sill > 0 && hem > 250
                ? { tone: 'good', code: 'below-sill', amount: sill - hem }
                : { tone: 'caution', code: 'above-floor', amount: hem }

  const hidden = (span: Span) =>
    r.windows.reduce(
      (sum, w) => sum + Math.max(0, Math.min(span.right, w.x + w.width) - Math.max(span.left, w.x)),
      0,
    )
  const spans = panelSpans(r, 1)
  const left = r.curtain.arrangement === 'single-right' ? 0 : hidden(spans[0])
  const right = r.curtain.arrangement === 'single-left' ? 0 : hidden(spans[spans.length - 1])
  return { width, length, open: { tone: left + right < 1 ? 'good' : 'caution', left, right } }
}
