import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { CameraRig } from './CameraRig'
import { Lighting } from './Lighting'
import { RoomModel } from './RoomModel'

export default function Scene() {
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      shadows={{ type: THREE.PCFShadowMap }}
      gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping }}
      camera={{ fov: 36, near: 0.05, far: 80, position: [4, 4, 8] }}
      aria-label="3D view of your room"
      role="img"
    >
      <CameraRig />
      <Lighting />
      <RoomModel />
    </Canvas>
  )
}
