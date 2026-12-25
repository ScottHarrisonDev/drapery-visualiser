import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { WALLS } from '../domain/types'
import { useResolved, useStore } from '../store'
import { live, m, step } from './motion'
import { inwardNormal } from './walls'

const DAY = new THREE.Color('#e4e7e8')
const NIGHT = new THREE.Color('#1a1e25')
/** Share of daylight each fabric lets through when drawn. */
const THROUGH = { 'semi-transparent': 0.6, blackout: 0.03 } as const

/** Soft, directionless light for the whole room, generated locally rather than downloaded. */
function useRoomEnvironment() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const target = pmrem.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = target.texture
    return () => {
      scene.environment = null
      target.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])
}

export function Lighting() {
  useRoomEnvironment()
  const invalidate = useThree((s) => s.invalidate)
  const { room, windows, curtains } = useResolved()
  const night = useStore((s) => s.night)
  const sun = useRef<THREE.DirectionalLight>(null)
  const lamp = useRef<THREE.PointLight>(null)
  const sky = useRef<THREE.HemisphereLight>(null)
  const mix = useRef({ night: night ? 1 : 0, daylight: 1 })

  /** The sun shines in through whichever wall has the most glass. */
  const sunAt = useMemo(() => {
    const glass = WALLS.map((wall) =>
      windows.filter((w) => w.wall === wall).reduce((a, w) => a + w.width * w.height, 0),
    )
    const out = inwardNormal(WALLS[glass.indexOf(Math.max(...glass))]).negate()
    out.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.5)
    return out.multiplyScalar(0.8).setY(0.62).normalize().multiplyScalar(20)
  }, [windows])

  const reach = Math.hypot(m(room.width), m(room.depth), m(room.height)) / 2 + 0.4

  useEffect(() => {
    sun.current?.shadow.camera.updateProjectionMatrix()
    invalidate()
  }, [reach, sunAt, invalidate])

  useFrame(({ scene }, delta) => {
    const s = mix.current
    let glass = 0
    let light = 0
    for (const w of windows) {
      const area = w.width * w.height
      const r = curtains.find((c) => c.curtain.windowIds.includes(w.id))
      const open = r ? (live.open.get(r.curtain.id) ?? r.curtain.open) : 1
      const closed = r ? (1 - open) * Math.min(1, r.fullness) : 0
      glass += area
      light += area * (1 - closed * (1 - (r ? THROUGH[r.curtain.opacity] : 1)))
    }
    const targetDaylight = glass > 0 ? light / glass : 1
    const targetNight = night ? 1 : 0
    const dt = step(delta)
    s.night = THREE.MathUtils.damp(s.night, targetNight, 5, dt)
    s.daylight = THREE.MathUtils.damp(s.daylight, targetDaylight, 8, dt)
    if (Math.abs(s.night - targetNight) + Math.abs(s.daylight - targetDaylight) > 0.004) invalidate()
    else Object.assign(s, { night: targetNight, daylight: targetDaylight })

    const day = (1 - s.night) * (0.3 + 0.7 * s.daylight)
    scene.environmentIntensity = day * 0.42 + s.night * 0.12
    if (sky.current) sky.current.intensity = day * 2.5 + s.night * 0.2
    if (sun.current) sun.current.intensity = (1 - s.night) * 3.6
    if (lamp.current) {
      lamp.current.intensity = s.night * 9
    }
    scene.background ??= new THREE.Color()
    ;(scene.background as THREE.Color).lerpColors(DAY, NIGHT, s.night)
  })

  return (
    <>
      <hemisphereLight ref={sky} args={['#f6f8fa', '#e2d8c9', 1]} />
      <directionalLight
        ref={sun}
        position={sunAt}
        color="#fff3df"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.015}
        shadow-radius={3}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-near={20 - reach - 1}
        shadow-camera-far={20 + reach + 1}
      />
      <pointLight
        ref={lamp}
        position={[0, m(room.height) - 0.3, 0]}
        color="#ffcf96"
        decay={1.6}
      />
    </>
  )
}
