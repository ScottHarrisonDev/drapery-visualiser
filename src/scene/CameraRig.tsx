import { CameraControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { m, reducedMotion, step as clampStep } from './motion'
import { inwardNormal } from './walls'

const EYE_HEIGHT = 1.6
const FOV = { overview: 36, eye: 62 }

/** Finds where to look, and from how far, so the visible room fills the frame and sits in its centre. */
function frameRoom(from: THREE.Vector3, size: THREE.Vector3, aspect: number, fill: number) {
  const back = from.clone().normalize()
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize()
  const up = back.clone().cross(right)
  const half = Math.tan(THREE.MathUtils.degToRad(FOV.overview / 2))
  const corners: THREE.Vector3[] = []
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // The walls that meet at the nearest corner are faded out, so its top is never seen.
      const nearest = sx * back.x > 0 && sz * back.z > 0
      for (const y of nearest ? [-0.12] : [-0.12, size.y]) {
        corners.push(new THREE.Vector3((sx * (size.x + 0.24)) / 2, y, (sz * (size.z + 0.24)) / 2))
      }
    }
  }
  const target = new THREE.Vector3(0, size.y * 0.4, 0)
  let distance = size.length() * 2
  for (let pass = 0; pass < 8; pass++) {
    const seen = corners.map((c) => {
      const p = c.clone().sub(target)
      const depth = distance - p.dot(back)
      return [p.dot(right) / depth, p.dot(up) / depth]
    })
    const [xs, ys] = [seen.map((p) => p[0]), seen.map((p) => p[1])]
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    target.addScaledVector(right, ((x0 + x1) / 2) * distance).addScaledVector(up, ((y0 + y1) / 2) * distance)
    distance *= Math.max((x1 - x0) / (2 * half * aspect * 0.88), (y1 - y0) / (2 * half * fill))
  }
  return { target, distance }
}

export function CameraRig() {
  const controls = useRef<CameraControls>(null)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const invalidate = useThree((s) => s.invalidate)
  const aspect = useThree((s) => s.size.width / s.size.height)
  const room = useStore((s) => s.room)
  const wall = useStore((s) => s.wall)
  const step = useStore((s) => s.step)
  const view = useStore((s) => s.camera)
  const placed = useRef(false)
  // Rounded so that small panel changes do not pull the camera away from the user.
  const shape = Math.round(aspect * 5) / 5

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const animate = placed.current && !reducedMotion()
    placed.current = true
    const inward = inwardNormal(wall)
    const depth = m(wall === 'back' || wall === 'front' ? room.depth : room.width)
    const height = m(room.height)

    if (view === 'eye') {
      c.minDistance = c.maxDistance = 0.01
      c.azimuthRotateSpeed = c.polarRotateSpeed = -0.35
      c.minPolarAngle = 0.5
      c.maxPolarAngle = 2.5
      const from = inward.clone().multiplyScalar(depth / 2 - 0.45).setY(Math.min(EYE_HEIGHT, height - 0.3))
      const look = inward.clone().multiplyScalar(-depth / 2).setY(Math.min(1.3, height / 2))
      const to = from.clone().add(look.sub(from).normalize().multiplyScalar(0.01))
      void c.setLookAt(...from.toArray(), ...to.toArray(), animate)
    } else {
      c.azimuthRotateSpeed = c.polarRotateSpeed = 0.8
      c.minPolarAngle = 0.1
      c.maxPolarAngle = Math.PI / 2 - 0.02
      const turn = step === 'room' ? 0.55 : 0.28
      const from = inward
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), turn)
        .multiplyScalar(Math.cos(0.34))
        .setY(Math.sin(0.34))
      const size = new THREE.Vector3(m(room.width), height, m(room.depth))
      // Leave room for the controls that float over the scene.
      const { target, distance } = frameRoom(from, size, shape, step === 'view' ? 0.66 : 0.78)
      c.minDistance = 1.2
      c.maxDistance = distance * 2.2
      from.multiplyScalar(distance).add(target)
      void c.setLookAt(...from.toArray(), ...target.toArray(), animate)
    }
    invalidate()
  }, [room.width, room.depth, room.height, wall, step === 'room', step === 'view', view, shape, invalidate])

  useFrame((_, delta) => {
    const target = FOV[view]
    if (Math.abs(camera.fov - target) < 0.05) return
    camera.fov = reducedMotion() ? target : THREE.MathUtils.damp(camera.fov, target, 6, clampStep(delta))
    camera.updateProjectionMatrix()
    invalidate()
  })

  return <CameraControls ref={controls} makeDefault smoothTime={0.32} truckSpeed={0} />
}
