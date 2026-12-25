import * as THREE from 'three'
import type { Room, WallId } from '../domain/types'
import { m } from './motion'

const TURN: Record<WallId, number> = {
  back: 0,
  right: -Math.PI / 2,
  front: Math.PI,
  left: Math.PI / 2,
}

/** Placement for a wall's own coordinates: x from its left end, y up, z into the room. */
export function wallTransform(room: Room, wall: WallId): { position: [number, number, number]; turn: number } {
  const w = m(room.width) / 2
  const d = m(room.depth) / 2
  const position: Record<WallId, [number, number, number]> = {
    back: [-w, 0, -d],
    right: [w, 0, -d],
    front: [w, 0, d],
    left: [-w, 0, d],
  }
  return { position: position[wall], turn: TURN[wall] }
}

export const inwardNormal = (wall: WallId) =>
  new THREE.Vector3(Math.round(Math.sin(TURN[wall])), 0, Math.round(Math.cos(TURN[wall])))

/** Is the camera on the outside of this wall? */
export function isBehind(room: Room, wall: WallId, camera: THREE.Vector3): boolean {
  const reach = wall === 'back' || wall === 'front' ? m(room.depth) / 2 : m(room.width) / 2
  return inwardNormal(wall).dot(camera) < -reach
}
