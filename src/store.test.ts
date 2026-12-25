import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from './store'

const initial = useStore.getState()
const s = () => useStore.getState()
const ids = () => s().windows.toSorted((a, b) => a.x - b.x).map((w) => w.id)

beforeEach(() => {
  useStore.setState(initial, true)
  s().setRoom({ width: 8000 })
  s().addWindow('casement')
  s().addWindow('sash')
})

describe('curtains and windows', () => {
  it('gives every new window its own curtain, styled like the last one edited', () => {
    s().editCurtain(s().curtains[0].id, { colour: 'navy' })
    s().selectWall('left')
    s().addWindow('patio')
    expect(s().curtains).toHaveLength(4)
    expect(s().curtains.at(-1)!.colour).toBe('navy')
  })

  it('combining keeps the left curtain and its settings', () => {
    const [a, b] = ids()
    const left = s().curtains.find((c) => c.windowIds.includes(a))!
    s().editCurtain(left.id, { colour: 'sage' })
    s().combine(a)
    expect(s().curtains).toHaveLength(2)
    expect(s().curtains.find((c) => c.id === left.id)).toMatchObject({ windowIds: [a, b], colour: 'sage' })
  })

  it('splitting gives each window a copy', () => {
    const [a, b] = ids()
    s().combine(a)
    const joined = s().curtains.find((c) => c.windowIds.length === 2)!
    s().editCurtain(joined.id, { colour: 'blush' })
    s().split(joined.id)
    const copies = s().curtains.filter((c) => [a, b].includes(c.windowIds[0]))
    expect(copies.map((c) => [c.windowIds.length, c.colour])).toEqual([[1, 'blush'], [1, 'blush']])
  })

  it('takes a combined curtain through the loss of one window, then goes with the last', () => {
    const [a, b] = ids()
    s().combine(a)
    s().removeWindow(a)
    expect(s().curtains.some((c) => c.windowIds.length === 1 && c.windowIds[0] === b)).toBe(true)
    s().removeWindow(b)
    expect(s().curtains).toHaveLength(1)
  })

  it('applies a look to every curtain without touching pole placement', () => {
    const [first, second] = s().curtains
    s().editCurtain(second.id, { overhangLeft: 50 })
    s().editCurtain(first.id, { colour: 'charcoal', lengthStyle: 'puddle', overhangLeft: 300 })
    s().applyToAll(first.id)
    expect(s().curtains.every((c) => c.colour === 'charcoal' && c.lengthStyle === 'puddle')).toBe(true)
    expect(s().curtains.find((c) => c.id === second.id)!.overhangLeft).toBe(50)
  })
})
