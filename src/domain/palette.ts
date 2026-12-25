import type { FloorId, PoleFinish } from './types'

export const FABRIC_COLOURS = [
  { id: 'white', name: 'White', hex: '#f2f1ec' },
  { id: 'ivory', name: 'Ivory', hex: '#eae0c8' },
  { id: 'oatmeal', name: 'Oatmeal', hex: '#d3c4a9' },
  { id: 'taupe', name: 'Taupe', hex: '#9c8877' },
  { id: 'light-grey', name: 'Light grey', hex: '#b9bcbd' },
  { id: 'charcoal', name: 'Charcoal', hex: '#44474b' },
  { id: 'sage', name: 'Sage', hex: '#93a189' },
  { id: 'navy', name: 'Navy', hex: '#2b3a59' },
  { id: 'terracotta', name: 'Terracotta', hex: '#b9643f' },
  { id: 'blush', name: 'Blush', hex: '#dab2a8' },
] as const

export const fabricHex = (id: string) =>
  FABRIC_COLOURS.find((c) => c.id === id)?.hex ?? FABRIC_COLOURS[0].hex

export const WALL_COLOURS = [
  { name: 'Chalk', hex: '#efeeea' },
  { name: 'Putty', hex: '#d9d2c5' },
  { name: 'Pale blue', hex: '#c9d5dc' },
  { name: 'Soft green', hex: '#c3ccbd' },
  { name: 'Plaster pink', hex: '#e2cabf' },
  { name: 'Slate', hex: '#6c757c' },
] as const

export const FLOORS: { id: FloorId; name: string; hex: string }[] = [
  { id: 'oak', name: 'Oak', hex: '#c39d6f' },
  { id: 'walnut', name: 'Walnut', hex: '#6f4c35' },
  { id: 'carpet', name: 'Carpet', hex: '#b8b1a6' },
  { id: 'stone', name: 'Stone', hex: '#a9aaa6' },
]

export const POLE_FINISHES: Record<
  PoleFinish,
  { name: string; hex: string; metalness: number; roughness: number }
> = {
  black: { name: 'Black', hex: '#1d1e20', metalness: 0.4, roughness: 0.45 },
  brass: { name: 'Brass', hex: '#c39a4e', metalness: 1, roughness: 0.28 },
  steel: { name: 'Brushed steel', hex: '#b4b8bb', metalness: 1, roughness: 0.36 },
  wood: { name: 'Wood', hex: '#a3764a', metalness: 0, roughness: 0.6 },
}
