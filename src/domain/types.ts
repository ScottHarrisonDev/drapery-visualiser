/** Every length in the domain is in millimetres. */
export type Mm = number

/**
 * Walls run clockwise as seen from above, so the right-hand end of one wall
 * (viewed from inside the room) meets the left-hand end of the next.
 */
export const WALLS = ['back', 'right', 'front', 'left'] as const
export type WallId = (typeof WALLS)[number]

export const WALL_NAMES: Record<WallId, string> = {
  back: 'Back wall',
  right: 'Right wall',
  front: 'Front wall',
  left: 'Left wall',
}

export type FloorId = 'oak' | 'walnut' | 'carpet' | 'stone'

export interface Room {
  width: Mm
  depth: Mm
  height: Mm
  wallColour: string
  floor: FloorId
}

export type WindowStyle = 'casement' | 'sash' | 'patio'

export interface Window {
  id: string
  wall: WallId
  style: WindowStyle
  /** Left edge, measured from the wall's left end as seen from inside. */
  x: Mm
  width: Mm
  height: Mm
  sill: Mm
}

export type Arrangement = 'pair' | 'single-left' | 'single-right'
export type LengthStyle = 'sill' | 'below-sill' | 'floor' | 'break' | 'puddle' | 'custom'
export type Opacity = 'semi-transparent' | 'blackout'
export type PoleFinish = 'black' | 'brass' | 'steel' | 'wood'

export interface CurtainSettings {
  overhangLeft: Mm
  overhangRight: Mm
  rise: Mm
  finish: PoleFinish
  arrangement: Arrangement
  /** 'recommend' works the size out; 'own' uses the panel the user already has in mind. */
  sizing: 'recommend' | 'own'
  fullness: number
  lengthStyle: LengthStyle
  /** Used when sizing is 'own'. */
  panelWidth: Mm
  /** Used when sizing is 'own', or when the length style is 'custom'. */
  drop: Mm
  colour: string
  opacity: Opacity
}

export interface Curtain extends CurtainSettings {
  id: string
  /** Neighbouring windows on one wall, left to right. */
  windowIds: string[]
  /** How far open the user has asked for: 0 is closed, 1 is fully open. */
  open: number
}

export interface Design {
  room: Room
  windows: Window[]
  curtains: Curtain[]
}
