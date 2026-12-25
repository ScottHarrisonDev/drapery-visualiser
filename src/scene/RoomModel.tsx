import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { FLOORS } from '../domain/palette'
import { WALLS, type Room, type WallId, type Window } from '../domain/types'
import { wallLength } from '../domain/windows'
import { useResolved, useStore } from '../store'
import { CurtainModel } from './CurtainModel'
import { live, m, step } from './motion'
import { cornerShade } from './shading'
import { floorTexture } from './textures'
import { isBehind, wallTransform } from './walls'
import { WindowModel } from './WindowModel'

const THICKNESS = 0.12
const SKIRTING = { height: 0.1, depth: 0.015 }

function wallGeometry(length: number, height: number, windows: Window[]) {
  const shape = new THREE.Shape()
  shape.moveTo(-THICKNESS, 0)
  shape.lineTo(length + THICKNESS, 0)
  shape.lineTo(length + THICKNESS, height)
  shape.lineTo(-THICKNESS, height)
  shape.closePath()
  for (const w of windows) {
    const hole = new THREE.Path()
    const [l, r] = [m(w.x), m(w.x + w.width)]
    // A hole may not share an edge with the outline, so floor-level windows start a hair above it.
    const [b, t] = [Math.max(0.001, m(w.sill)), m(w.sill + w.height)]
    hole.moveTo(l, b)
    hole.lineTo(l, t)
    hole.lineTo(r, t)
    hole.lineTo(r, b)
    hole.closePath()
    shape.holes.push(hole)
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: THICKNESS, bevelEnabled: false })
  g.translate(0, 0, -THICKNESS)
  return g
}

/** Skirting runs along the wall and breaks wherever a window reaches the floor. */
function skirtingRuns(length: number, windows: Window[]): [number, number][] {
  const runs: [number, number][] = []
  let from = 0
  for (const w of windows.filter((x) => m(x.sill) < SKIRTING.height).sort((a, b) => a.x - b.x)) {
    runs.push([from, m(w.x)])
    from = m(w.x + w.width)
  }
  runs.push([from, length])
  return runs.filter(([a, b]) => b - a > 0.001)
}

/** Stops drawing everything on a wall the camera is behind, while it goes on casting shadows. */
function setDrawn(group: THREE.Object3D, drawn: boolean) {
  group.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.Material | undefined
    if (!mat) return
    mat.userData.colorWrite ??= mat.colorWrite
    mat.userData.depthWrite ??= mat.depthWrite
    mat.colorWrite = drawn && mat.userData.colorWrite
    mat.depthWrite = drawn && mat.userData.depthWrite
  })
}

function Wall({ room, wall, windows, children }: { room: Room; wall: WallId; windows: Window[]; children: ReactNode }) {
  const invalidate = useThree((s) => s.invalidate)
  const length = m(wallLength(room, wall))
  const height = m(room.height)
  const { position, turn } = wallTransform(room, wall)
  const geometry = useMemo(() => wallGeometry(length, height, windows), [length, height, windows])
  const material = useRef<THREE.MeshStandardMaterial>(null)
  const fittings = useRef<THREE.Group>(null)

  useFrame(({ camera }, delta) => {
    const hidden = isBehind(room, wall, camera.position)
    live.hidden[wall] = hidden
    if (fittings.current) setDrawn(fittings.current, !hidden)
    const mat = material.current
    if (!mat) return
    const target = hidden ? 0 : 1
    if (Math.abs(mat.opacity - target) < 0.01) {
      mat.opacity = target
    } else {
      mat.opacity = THREE.MathUtils.damp(mat.opacity, target, 11, step(delta))
      invalidate()
    }
    mat.depthWrite = mat.opacity > 0.98
  })

  return (
    <group position={position} rotation-y={turn}>
      {/* Walls can fade, so they count as transparent; draw them before any sheer fabric. */}
      <mesh geometry={geometry} castShadow receiveShadow renderOrder={-1}>
        <meshStandardMaterial
          key={`${length}x${height}`}
          ref={material}
          color={room.wallColour}
          roughness={0.94}
          transparent
          onBeforeCompile={cornerShade(0, 0, length, height)}
          customProgramCacheKey={() => 'corner-shade'}
        />
      </mesh>
      <group ref={fittings}>
        {skirtingRuns(length, windows).map(([a, b]) => (
          <mesh key={`${a}-${b}`} position={[(a + b) / 2, SKIRTING.height / 2, SKIRTING.depth / 2]} receiveShadow castShadow>
            <boxGeometry args={[b - a, SKIRTING.height, SKIRTING.depth]} />
            <meshStandardMaterial color="#f5f5f2" roughness={0.55} />
          </mesh>
        ))}
        {children}
      </group>
    </group>
  )
}

function Ceiling({ room }: { room: Room }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const lamp = useRef<THREE.MeshStandardMaterial>(null)
  const night = useStore((s) => s.night)
  useFrame(({ camera }) => {
    const drawn = camera.position.y < m(room.height)
    for (const x of [mat.current, lamp.current]) if (x) x.colorWrite = x.depthWrite = drawn
  })
  return (
    <group position={[0, m(room.height), 0]}>
      <mesh position={[0, THICKNESS / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[m(room.width) + THICKNESS * 2, THICKNESS, m(room.depth) + THICKNESS * 2]} />
        <meshStandardMaterial ref={mat} color="#f6f6f3" roughness={0.95} emissive="#f6f3ec" emissiveIntensity={night ? 0.03 : 0.2} />
      </mesh>
      <mesh position={[0, -0.025, 0]}>
        <cylinderGeometry args={[0.17, 0.17, 0.05, 48]} />
        <meshStandardMaterial ref={lamp} color="#f4f0e6" emissive="#ffd9a0" emissiveIntensity={night ? 1.3 : 0} />
      </mesh>
    </group>
  )
}

function Floor({ room }: { room: Room }) {
  const floor = FLOORS.find((f) => f.id === room.floor)!
  const { map, size, roughness } = floorTexture(floor.id, floor.hex)
  const [w, d] = [m(room.width), m(room.depth)]
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, d)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / size, (uv.getY(i) * d) / size)
    return g
  }, [w, d, size])
  return (
    <>
      <mesh geometry={geometry} rotation-x={-Math.PI / 2} receiveShadow>
        <meshStandardMaterial
          key={`${floor.id}-${w}x${d}`}
          map={map}
          roughness={roughness}
          bumpMap={map}
          bumpScale={floor.id === 'carpet' ? 1.5 : 0.4}
          onBeforeCompile={cornerShade(-w / 2, -d / 2, w / 2, d / 2)}
          customProgramCacheKey={() => 'corner-shade'}
        />
      </mesh>
      <mesh position={[0, -0.062, 0]} castShadow>
        <boxGeometry args={[w + THICKNESS * 2, 0.12, d + THICKNESS * 2]} />
        <meshStandardMaterial color="#dcdad5" roughness={1} />
      </mesh>
    </>
  )
}

export function RoomModel() {
  const { room, windows, curtains } = useResolved()
  const step = useStore((s) => s.step)
  const night = useStore((s) => s.night)
  const windowId = useStore((s) => s.windowId)
  const selectWindow = useStore((s) => s.selectWindow)
  const setOpen = useStore((s) => s.setOpen)

  const byWall = useMemo(
    () => Object.fromEntries(WALLS.map((w) => [w, windows.filter((x) => x.wall === w)])) as Record<WallId, Window[]>,
    [windows],
  )

  return (
    <>
      <Floor room={room} />
      <Ceiling room={room} />
      {WALLS.map((wall) => (
        <Wall key={wall} room={room} wall={wall} windows={byWall[wall]}>
          {byWall[wall].map((w) => (
            <WindowModel
              key={w.id}
              window={w}
              night={night}
              selected={step === 'windows' && w.id === windowId}
              onSelect={step === 'windows' ? () => !live.hidden[wall] && selectWindow(w.id) : undefined}
            />
          ))}
          {/* Bare windows are easier to judge while they are being placed. */}
          {step !== 'windows' &&
            curtains
              .filter((r) => r.wall === wall)
              .map((r) => (
                <CurtainModel
                  key={r.curtain.id}
                  resolved={r}
                  night={night}
                  marked={step === 'curtains' && curtains.length > 1 && r.curtain.windowIds.includes(windowId ?? '')}
                  onToggle={
                    step === 'curtains' || step === 'view'
                      ? () => {
                          // Selecting turns the camera, which would be unwelcome while just looking around.
                          if (step === 'curtains') selectWindow(r.windows[0].id)
                          setOpen(r.curtain.id, r.curtain.open > 0.5 ? 0 : 1)
                        }
                      : undefined
                  }
                />
              ))}
        </Wall>
      ))}
    </>
  )
}
