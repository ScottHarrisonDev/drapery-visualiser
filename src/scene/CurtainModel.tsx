import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { FINIAL, HEADER, POLE_RADIUS, PROJECTION, type ResolvedCurtain } from '../domain/curtains'
import { foldLine, SEGMENTS_PER_WAVE, waveCount, type FoldLine } from '../domain/folds'
import { fabricHex, POLE_FINISHES } from '../domain/palette'
import type { Mm } from '../domain/types'
import { clamp } from '../domain/windows'
import { live, m, reducedMotion, step } from './motion'
import { softPatch } from './shading'
import { weaveTexture } from './textures'

const ROWS = 30
/** Rows kept for cloth lying on the floor when a curtain is longer than its wall. */
const FLOOR_ROWS = 9
const WEAVE_REPEAT: Mm = 40
const GLOW_EDGE: Mm = 90
const MAX_SWAY: Mm = 110

interface Panel {
  fixed: Mm
  /** Direction from the fixed edge towards the leading edge. */
  dir: 1 | -1
}

function panelsOf(r: ResolvedCurtain): Panel[] {
  const left: Panel = { fixed: r.railLeft, dir: 1 }
  const right: Panel = { fixed: r.railRight, dir: -1 }
  if (r.curtain.arrangement === 'pair') return [left, right]
  return [r.curtain.arrangement === 'single-left' ? left : right]
}

function panelGeometry(panelWidth: Mm): THREE.BufferGeometry {
  const cols = waveCount(panelWidth) * SEGMENTS_PER_WAVE + 1
  const count = cols * (ROWS + 1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
  g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(count), 1))
  g.setAttribute('crease', new THREE.BufferAttribute(new Float32Array(count), 1))
  const index: number[] = []
  // Built fold by fold, not row by row: sheer fabric blends in this order, and
  // working down each fold keeps the overlaps free of horizontal seams.
  for (let i = 0; i < cols - 1; i++) {
    for (let j = 0; j < ROWS; j++) {
      const a = j * cols + i
      index.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1)
    }
  }
  g.setIndex(index)
  return g
}

/** Hangs the fabric: folds come from the domain, everything added here is a few millimetres of life. */
function drape(g: THREE.BufferGeometry, r: ResolvedCurtain, p: Panel, line: FoldLine, sway: Mm) {
  const cols = line.x.length
  const pos = g.attributes.position.array as Float32Array
  const uv = g.attributes.uv.array as Float32Array
  const glow = g.attributes.glow.array as Float32Array
  const crease = g.attributes.crease.array as Float32Array
  const top = r.railY + HEADER
  const spare = Math.max(0, -r.hem)
  const hanging = r.drop - spare
  const hangRows = spare > 0 ? ROWS - FLOOR_ROWS : ROWS
  const grip = spare > 0 ? 0.35 : 1

  for (let j = 0; j <= ROWS; j++) {
    const onFloor = j > hangRows ? ((j - hangRows) / FLOOR_ROWS) * spare : 0
    const depth = j <= hangRows ? (j / hangRows) * hanging : hanging + onFloor
    const t = Math.min(1, depth / hanging)
    const below = clamp((depth - HEADER * 2) / hanging, 0, 1)
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1)
      const wave = (i / SEGMENTS_PER_WAVE) * Math.PI
      const inner = Math.sin(Math.PI * u)
      let lx =
        line.x[i] +
        below * inner * 9 * Math.sin(wave * 0.73 + t * 2.1) +
        sway * grip * p.dir * below * below * (0.15 + 0.85 * u)
      const swell = 1 + below * 0.1 * Math.sin(wave * 0.61 + t * 1.7 + 1)
      let z = line.z[i] * swell
      let y = top - depth
      if (onFloor > 0) {
        // Spare cloth buckles into a low, rounded roll in front of the hem line.
        const f = onFloor / spare
        const crumple = 0.5 + 0.5 * Math.sin(wave * 0.83 + f * 2.2)
        y = 4 + Math.min(spare * 0.3, 42) * Math.sin(Math.PI * Math.sqrt(f)) * (0.55 + 0.45 * crumple)
        lx += inner * f * 22 * Math.sin(wave * 1.17 + 0.6)
        z = z * (1 - 0.45 * f) + onFloor * (0.5 + 0.18 * crumple)
      }
      const k = j * cols + i
      const x = p.fixed + p.dir * lx
      pos[k * 3] = m(x)
      pos[k * 3 + 1] = m(y)
      pos[k * 3 + 2] = m(PROJECTION + z)
      uv[k * 2] = (u * r.panelWidth) / WEAVE_REPEAT
      uv[k * 2 + 1] = depth / WEAVE_REPEAT

      let lit = 0
      for (const w of r.windows) {
        const inX = Math.min(x - w.x, w.x + w.width - x)
        const inY = Math.min(y - w.sill, w.sill + w.height - y)
        lit = Math.max(lit, clamp(Math.min(inX, inY) / GLOW_EDGE + 0.5, 0, 1))
      }
      glow[k] = lit
      // Valleys between folds are shaded in proportion to how deep they are.
      crease[k] = clamp(0.5 - line.z[i] / 90, 0, 1) * clamp(Math.abs(line.z[i]) / 20, 0, 1)
    }
  }
  for (const name of ['position', 'uv', 'glow', 'crease']) g.attributes[name].needsUpdate = true
  g.computeVertexNormals()
  g.computeBoundingSphere()
}

const ringAt = new THREE.Object3D()

function placeRings(rings: THREE.InstancedMesh, r: ResolvedCurtain, p: Panel, line: FoldLine) {
  for (let k = 0; k < rings.count; k++) {
    const i = SEGMENTS_PER_WAVE / 4 + (k * SEGMENTS_PER_WAVE) / 2
    const dx = (line.x[i + 1] - line.x[i - 1]) * p.dir
    const dz = line.z[i + 1] - line.z[i - 1]
    ringAt.position.set(m(p.fixed + p.dir * line.x[i]), m(r.railY), m(PROJECTION + line.z[i]))
    ringAt.rotation.y = Math.atan2(-dz, dx)
    ringAt.updateMatrix()
    rings.setMatrixAt(k, ringAt.matrix)
  }
  rings.instanceMatrix.needsUpdate = true
  rings.computeBoundingSphere()
}

/** Shades the valleys between folds, and lets fabric glow where daylight falls on it from behind. */
function shadeFabric(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'attribute float glow;\nattribute float crease;\nvarying float vGlow;\nvarying float vCrease;\nvoid main() {\nvGlow = glow;\nvCrease = crease;')
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', 'varying float vGlow;\nvarying float vCrease;\nvoid main() {')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.48 * vCrease;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGlow;')
}

/** Shadow maps are all or nothing, so half-transparent cloth blocks every other texel. */
function makeSheerShadow() {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      'void main() {\nif (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5) discard;',
    )
  }
  return mat
}
const sheerShadow = makeSheerShadow()

interface Props {
  resolved: ResolvedCurtain
  night: boolean
  marked: boolean
  onToggle?: () => void
}

export function CurtainModel({ resolved: r, night, marked, onToggle }: Props) {
  const invalidate = useThree((s) => s.invalidate)
  const { curtain } = r
  const panels = panelsOf(r)
  const waves = waveCount(r.panelWidth)

  const geometries = useMemo(
    () => panels.map(() => panelGeometry(r.panelWidth)),
    // Only the number of folds changes the mesh; its shape is written by drape().
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [waves, panels.length],
  )
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries])

  const rings = useRef<(THREE.InstancedMesh | null)[]>([])
  const patches = useRef<(THREE.Group | null)[]>([])
  const motion = useRef({
    open: live.open.get(curtain.id) ?? curtain.open,
    speed: 0,
    sway: 0,
    swaySpeed: 0,
  })

  const hang = () => {
    const { open, sway } = motion.current
    const width = r.closedWidth + (r.openWidth - r.closedWidth) * clamp(open, 0, 1)
    const line = foldLine(r.panelWidth, width)
    panels.forEach((p, i) => {
      drape(geometries[i], r, p, line, sway)
      const mesh = rings.current[i]
      if (mesh) placeRings(mesh, r, p, line)
      const patch = patches.current[i]
      if (patch) {
        patch.position.x = m(p.fixed + (p.dir * width) / 2)
        patch.scale.x = m(width) + 0.28
      }
    })
    live.open.set(curtain.id, open)
  }

  useLayoutEffect(() => {
    hang()
    invalidate()
  })
  useEffect(() => () => void live.open.delete(curtain.id), [curtain.id])

  useFrame((_, delta) => {
    const s = motion.current
    const target = curtain.open
    const settled =
      Math.abs(target - s.open) < 0.0005 && Math.abs(s.speed) < 0.001 && Math.abs(s.sway) < 0.3 && Math.abs(s.swaySpeed) < 1
    if (settled) {
      if (s.open !== target || s.sway !== 0) {
        Object.assign(s, { open: target, speed: 0, sway: 0, swaySpeed: 0 })
        hang()
      }
      return
    }
    if (reducedMotion()) {
      Object.assign(s, { open: target, speed: 0, sway: 0, swaySpeed: 0 })
    } else {
      const dt = step(delta) / 4
      for (let i = 0; i < 4; i++) {
        s.speed += (10 * (target - s.open) - 6.3 * s.speed) * dt
        s.open += s.speed * dt
        // The hem trails behind the rail, then swings back to rest.
        const leading = s.speed * (r.openWidth - r.closedWidth)
        s.swaySpeed += (34 * (-leading * 0.13 - s.sway) - 4.2 * s.swaySpeed) * dt
        s.sway = clamp(s.sway + s.swaySpeed * dt, -MAX_SWAY, MAX_SWAY)
      }
    }
    hang()
    invalidate()
  })

  const colour = fabricHex(curtain.colour)
  const sheer = curtain.opacity === 'semi-transparent'
  const finish = POLE_FINISHES[curtain.finish]
  const metal = <meshStandardMaterial color={finish.hex} metalness={finish.metalness} roughness={finish.roughness} />
  const railMid = m((r.railLeft + r.railRight) / 2)
  const brackets = [r.railLeft + 12, r.railRight - 12]
  if (curtain.arrangement === 'pair' && r.railWidth > 2400) brackets.push((r.railLeft + r.railRight) / 2)
  const hemY = Math.max(0, r.hem)
  const height = r.railY + HEADER - hemY

  return (
    <group>
      {geometries.map((g, i) => (
        <group key={`${i}-${waves}`}>
          <group
            ref={(patch) => {
              patches.current[i] = patch
            }}
          >
            <mesh position={[0, m(hemY + height / 2) - 0.03, 0.004]} scale-y={m(height) + 0.2}>
              <planeGeometry />
              <meshBasicMaterial map={softPatch()} transparent opacity={0.2} depthWrite={false} />
            </mesh>
            {r.hem < 400 && (
              <mesh position={[0, 0.003, m(PROJECTION)]} rotation-x={-Math.PI / 2} scale-y={0.42}>
                <planeGeometry />
                <meshBasicMaterial map={softPatch()} transparent opacity={0.4 * (1 - hemY / 400)} depthWrite={false} />
              </mesh>
            )}
          </group>
          <mesh
            geometry={g}
            renderOrder={1}
            castShadow
            receiveShadow
            customDepthMaterial={sheer ? sheerShadow : undefined}
            key={curtain.opacity}
          >
            <meshStandardMaterial
              color={colour}
              roughness={0.92}
              side={THREE.DoubleSide}
              bumpMap={weaveTexture()}
              bumpScale={sheer ? 0.5 : 0.8}
              transparent={sheer}
              opacity={sheer ? 0.72 : 1}
              depthWrite={!sheer}
              emissive={colour}
              emissiveIntensity={sheer && !night ? 0.45 : 0}
              onBeforeCompile={shadeFabric}
            />
          </mesh>
          <instancedMesh
            ref={(mesh) => {
              rings.current[i] = mesh
            }}
            args={[undefined, undefined, waves * 2]}
            castShadow
          >
            <torusGeometry args={[0.024, 0.0045, 8, 24]} />
            {metal}
          </instancedMesh>
        </group>
      ))}

      <mesh position={[railMid, m(r.railY), m(PROJECTION)]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[m(POLE_RADIUS), m(POLE_RADIUS), m(r.railWidth), 24]} />
        {metal}
      </mesh>
      {[r.railLeft - FINIAL / 2, r.railRight + FINIAL / 2].map((x, i) => (
        <mesh key={i} position={[m(x), m(r.railY), m(PROJECTION)]} rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.021, 0.021, m(FINIAL), 28]} />
          {metal}
        </mesh>
      ))}
      {brackets.map((x) => (
        <group key={x} position={[m(x), m(r.railY), 0]} rotation-x={Math.PI / 2}>
          <mesh position={[0, m(PROJECTION) / 2, 0]} castShadow>
            <cylinderGeometry args={[0.007, 0.007, m(PROJECTION), 12]} />
            {metal}
          </mesh>
          <mesh position={[0, 0.004, 0]}>
            <cylinderGeometry args={[0.026, 0.026, 0.008, 24]} />
            {metal}
          </mesh>
        </group>
      ))}

      {onToggle && (
        <mesh
          position={[railMid, m(hemY + height / 2), m(PROJECTION + 65)]}
          onClick={(e) => {
            if (e.delta > 6 || live.hidden[r.wall]) return
            e.stopPropagation()
            onToggle()
          }}
          onPointerOver={() => {
            if (!live.hidden[r.wall]) document.body.style.cursor = 'pointer'
          }}
          onPointerOut={() => {
            document.body.style.cursor = ''
          }}
        >
          <planeGeometry args={[m(r.railWidth), m(height)]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
      )}
      {marked && (
        <mesh position={[railMid, 0.004, 0.3]}>
          <boxGeometry args={[m(r.railWidth), 0.006, 0.018]} />
          <meshBasicMaterial color="#2f5bd3" toneMapped={false} />
        </mesh>
      )}
    </group>
  )
}
