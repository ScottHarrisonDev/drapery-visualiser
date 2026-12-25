import * as THREE from 'three'
import type { FloorId } from '../domain/types'

/** Small seeded generator, so textures look the same on every load. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function canvas(size: number, draw: (g: CanvasRenderingContext2D, r: () => number) => void) {
  const el = document.createElement('canvas')
  el.width = el.height = size
  draw(el.getContext('2d')!, random(7))
  const t = new THREE.CanvasTexture(el)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

const shade = (hex: string, amount: number) => {
  const c = new THREE.Color(hex)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl, THREE.SRGBColorSpace)
  return `#${c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)), THREE.SRGBColorSpace).getHexString()}`
}

function planks(base: string) {
  return canvas(1024, (g, r) => {
    const rows = 8
    const h = 1024 / rows
    for (let row = 0; row < rows; row++) {
      const offset = Math.floor(r() * 1024)
      for (let k = 0; k < 2; k++) {
        const x = offset + k * 512
        g.fillStyle = shade(base, (r() - 0.5) * 0.09)
        const grain = Array.from({ length: 26 }, () => [r() * h, (r() - 0.5) * 8, r()])
        for (const shift of [0, -1024]) {
          g.save()
          g.beginPath()
          g.rect(x + shift, row * h, 512, h)
          g.clip()
          g.fillRect(x + shift, row * h, 512, h)
          for (const [y, bend, a] of grain) {
            g.strokeStyle = `rgba(50,28,12,${0.03 + a * 0.08})`
            g.lineWidth = 0.6 + a * 2
            g.beginPath()
            g.moveTo(x + shift, row * h + y)
            g.bezierCurveTo(x + shift + 170, row * h + y + bend, x + shift + 340, row * h + y - bend, x + shift + 512, row * h + y)
            g.stroke()
          }
          g.fillStyle = 'rgba(30,18,8,.42)'
          g.fillRect(x + shift, row * h, 512, 2)
          g.fillRect(x + shift, row * h, 2, h)
          g.restore()
          g.fillStyle = shade(base, 0)
        }
      }
    }
  })
}

const carpet = (base: string) =>
  canvas(512, (g, r) => {
    g.fillStyle = base
    g.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.09)' : 'rgba(40,30,20,.09)'
      g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2)
    }
  })

const stone = (base: string) =>
  canvas(1024, (g, r) => {
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * 512
      const y = Math.floor(i / 2) * 512
      g.fillStyle = shade(base, (r() - 0.5) * 0.04)
      g.fillRect(x, y, 512, 512)
      for (let k = 0; k < 700; k++) {
        g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(50,50,50,.03)'
        g.beginPath()
        g.arc(x + r() * 512, y + r() * 512, 1 + r() * 9, 0, 7)
        g.fill()
      }
      g.strokeStyle = 'rgba(70,70,68,.5)'
      g.lineWidth = 5
      g.strokeRect(x, y, 512, 512)
    }
  })

const cache = new Map<string, THREE.Texture>()
function once(key: string, make: () => THREE.Texture) {
  let t = cache.get(key)
  if (!t) cache.set(key, (t = make()))
  return t
}

/** Floor texture and the real-world size, in metres, of one repeat. */
export function floorTexture(id: FloorId, hex: string): { map: THREE.Texture; size: number; roughness: number } {
  const map = once(`floor-${id}`, () => {
    const t = id === 'carpet' ? carpet(hex) : id === 'stone' ? stone(hex) : planks(hex)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  })
  if (id === 'carpet') return { map, size: 0.7, roughness: 1 }
  if (id === 'stone') return { map, size: 1.2, roughness: 0.5 }
  return { map, size: 1.5, roughness: 0.6 }
}

/** A plain weave used as a bump map; one repeat covers 4 cm of cloth. */
export const weaveTexture = () =>
  once('weave', () =>
    canvas(128, (g, r) => {
      g.fillStyle = '#808080'
      g.fillRect(0, 0, 128, 128)
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          const v = ((x + y) % 2 ? 150 : 100) + (r() - 0.5) * 50
          g.fillStyle = `rgb(${v},${v},${v})`
          g.fillRect(x * 4, y * 4, 4, 4)
        }
      }
    }),
  )

/** The view outside: open sky over soft, out-of-focus planting. */
export const outsideTexture = (night: boolean) =>
  once(`outside-${night}`, () => {
    const t = canvas(512, (g, r) => {
      const sky = g.createLinearGradient(0, 0, 0, 512)
      const stops = night
        ? ['#0a1224', '#16213a', '#222c40']
        : ['#a9cdea', '#dcebf3', '#f4f3ea']
      stops.forEach((c, i) => sky.addColorStop([0, 0.5, 0.75][i], c))
      g.fillStyle = sky
      g.fillRect(0, 0, 512, 512)
      g.filter = 'blur(9px)'
      const greens = night ? ['#0d1518', '#121c1d', '#0a1113'] : ['#8fa588', '#a7b899', '#7d9478']
      for (let layer = 0; layer < 3; layer++) {
        g.fillStyle = greens[layer]
        for (let i = 0; i < 26; i++) {
          g.beginPath()
          g.arc(r() * 540 - 14, 400 + layer * 34 + r() * 24, 24 + r() * 32, 0, 7)
          g.fill()
        }
        g.fillRect(0, 430 + layer * 32, 512, 200)
      }
    })
    t.colorSpace = THREE.SRGBColorSpace
    return t
  })
