import * as THREE from 'three'

/**
 * Darkens a flat surface gently towards its edges, the way corners of a real room
 * catch less light. Far cheaper on a phone than working it out from the scene.
 */
export function cornerShade(minX: number, minY: number, maxX: number, maxY: number) {
  const bounds = { value: new THREE.Vector4(minX, minY, maxX, maxY) }
  return (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uBounds = bounds
    shader.vertexShader = shader.vertexShader.replace(
      'void main() {',
      'varying vec2 vFlat;\nvoid main() {\nvFlat = position.xy;',
    )
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec4 uBounds;\nvarying vec2 vFlat;\nvoid main() {')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 lo = vFlat - uBounds.xy;
        vec2 hi = uBounds.zw - vFlat;
        vec4 near = 1.0 - exp(-max(vec4(lo, hi), 0.0) * 4.5);
        diffuseColor.rgb *= mix(0.78, 1.0, near.x * near.y * near.z * near.w);`,
      )
  }
}

let soft: THREE.Texture | null = null

/** A soft-edged dark patch, stretched behind and beneath curtains so they sit in the room. */
export function softPatch(): THREE.Texture {
  if (soft) return soft
  const size = 64
  const data = new Uint8Array(size * size * 4)
  const fade = (i: number) => {
    const d = Math.min(i, size - 1 - i) / (size * 0.28)
    const t = Math.min(1, d)
    return t * t * (3 - 2 * t)
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) data[(y * size + x) * 4 + 3] = 255 * fade(x) * fade(y)
  }
  soft = new THREE.DataTexture(data, size, size)
  soft.magFilter = soft.minFilter = THREE.LinearFilter
  soft.needsUpdate = true
  return soft
}
