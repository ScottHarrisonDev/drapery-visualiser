import { Edges } from '@react-three/drei'
import * as THREE from 'three'
import type { Window } from '../domain/types'
import { m } from './motion'
import { outsideTexture } from './textures'

const FRAME = 0.05
const SET_BACK = -0.07

interface BarProps {
  x: number
  y: number
  w: number
  h: number
  z?: number
  d?: number
}

const Bar = ({ x, y, w, h, z = SET_BACK, d = 0.05 }: BarProps) => (
  <mesh position={[x, y, z]} castShadow receiveShadow>
    <boxGeometry args={[w, h, d]} />
    <meshStandardMaterial color="#f7f7f4" roughness={0.45} />
  </mesh>
)

interface Props {
  window: Window
  night: boolean
  selected: boolean
  onSelect?: () => void
}

/** Drawn around the centre of the opening. */
export function WindowModel({ window: win, night, selected, onSelect }: Props) {
  const w = m(win.width)
  const h = m(win.height)
  const innerW = w - FRAME * 2
  const innerH = h - FRAME * 2
  const lights = win.style === 'sash' ? 1 : Math.max(win.width > 700 ? 2 : 1, Math.round(win.width / 900))
  const stile = win.style === 'patio' ? 0.09 : 0.06

  return (
    <group position={[m(win.x) + w / 2, m(win.sill) + h / 2, 0]}>
      <Bar x={0} y={h / 2 - FRAME / 2} w={w} h={FRAME} d={0.08} />
      <Bar x={0} y={-h / 2 + FRAME / 2} w={w} h={FRAME} d={0.08} />
      <Bar x={-w / 2 + FRAME / 2} y={0} w={FRAME} h={h} d={0.08} />
      <Bar x={w / 2 - FRAME / 2} y={0} w={FRAME} h={h} d={0.08} />

      {win.style === 'sash' ? (
        <>
          <Bar x={0} y={0} w={innerW} h={0.05} z={SET_BACK + 0.01} />
          {[-1, 1].map((side) => (
            <Bar key={side} x={side * (innerW / 2 - 0.02)} y={-innerH / 4} w={0.04} h={innerH / 2} z={SET_BACK + 0.02} />
          ))}
          <Bar x={0} y={-innerH / 2 + 0.03} w={innerW} h={0.06} z={SET_BACK + 0.02} />
          <Bar x={0} y={innerH / 4} w={0.022} h={innerH / 2} d={0.03} />
          <Bar x={0} y={-innerH / 4} w={0.022} h={innerH / 2} d={0.03} />
        </>
      ) : (
        Array.from({ length: lights }, (_, i) => {
          const lw = innerW / lights
          const cx = -innerW / 2 + lw * (i + 0.5)
          return (
            <group key={i}>
              <Bar x={cx - lw / 2 + stile / 2} y={0} w={stile} h={innerH} />
              <Bar x={cx + lw / 2 - stile / 2} y={0} w={stile} h={innerH} />
              <Bar x={cx} y={innerH / 2 - stile / 2} w={lw} h={stile} />
              <Bar x={cx} y={-innerH / 2 + stile * 0.7} w={lw} h={stile * 1.4} />
              {(i === 0 || win.style === 'patio') && (
                <mesh position={[cx + (lw / 2 - stile / 2) * (i % 2 ? -1 : 1), win.style === 'patio' ? 1.02 - h / 2 : -0.05, SET_BACK + 0.04]}>
                  <boxGeometry args={[0.018, 0.13, 0.03]} />
                  <meshStandardMaterial color="#a9acae" metalness={0.9} roughness={0.35} />
                </mesh>
              )}
            </group>
          )
        })
      )}

      <mesh position={[0, 0, SET_BACK]}>
        <planeGeometry args={[innerW, innerH]} />
        <meshStandardMaterial color="#dfeaf0" transparent opacity={0.1} roughness={0.05} metalness={0.1} depthWrite={false} />
      </mesh>
      {/* Faces into the room only, so it never hides the inside from someone looking in. */}
      <mesh position={[0, 0, -0.118]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={outsideTexture(night)} toneMapped={false} />
      </mesh>

      {win.sill > 0 && (
        <mesh position={[0, -h / 2 - 0.012, -0.045]} castShadow receiveShadow>
          <boxGeometry args={[w + 0.06, 0.024, 0.13]} />
          <meshStandardMaterial color="#f4f4f1" roughness={0.5} />
        </mesh>
      )}

      {onSelect && (
        <mesh
          position={[0, 0, 0.01]}
          onClick={(e) => {
            if (e.delta > 6) return
            e.stopPropagation()
            onSelect()
          }}
        >
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
      )}
      {selected && (
        <mesh position={[0, 0, 0.012]}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial visible={false} side={THREE.DoubleSide} />
          <Edges color="#2f5bd3" lineWidth={3} depthTest={false} renderOrder={5} />
        </mesh>
      )}
    </group>
  )
}
