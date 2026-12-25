import { describe, expect, it } from 'vitest'
import { assessFit, DEFAULT_SETTINGS, HEADER, PROJECTION, REACH, FINIAL, panelSpans, resolveDesign } from './curtains'
import { foldLine, stackWidth } from './folds'
import type { Curtain, Design, Room, Window } from './types'
import { formatLength, parseLength } from './units'
import { editWindow, fitWindows, placeNewWindow } from './windows'

const room: Room = { width: 4000, depth: 3500, height: 2400, wallColour: '#fff', floor: 'oak' }
const win = (p: Partial<Window> = {}): Window => ({
  id: 'w1', wall: 'back', style: 'casement', x: 1400, width: 1200, height: 1200, sill: 900, ...p,
})
const curtain = (p: Partial<Curtain> = {}): Curtain => ({
  ...DEFAULT_SETTINGS, id: 'c1', windowIds: ['w1'], open: 0, ...p,
})
const resolve = (d: Partial<Design>) =>
  resolveDesign({ room, windows: [win()], curtains: [curtain()], ...d })

describe('units', () => {
  it.each([
    ['120', 'cm', 1200], ['1.2m', 'cm', 1200], ['120 cm', 'ft', 1200], ["4'", 'ft', 1219.2],
    ['4′ 6″', 'ft', 1371.6], ['4ft 6in', 'cm', 1371.6], ["5' 6", 'ft', 1676.4], ['10', 'ft', 254], ['1,5', 'cm', 15],
  ] as const)('reads %s in %s', (text, unit, mm) => {
    expect(parseLength(text, unit)).toBeCloseTo(mm)
  })
  it('reads a bare number as feet when asked', () => expect(parseLength('13', 'ft', 'ft')).toBeCloseTo(3962.4))
  it.each(['', 'abc', '-5', '4 5 6'])('rejects "%s"', (t) => expect(parseLength(t, 'cm')).toBeNull())
  it.each([254, 1219.2, 1371.6, 3962.4])('round-trips %d mm in feet and inches', (mm) => {
    expect(parseLength(formatLength(mm, 'ft'), 'ft')).toBeCloseTo(mm, 0)
  })
})

describe('windows', () => {
  it('leaves windows that fit alone', () => {
    expect(fitWindows(room, [win()])).toEqual({ windows: [win()], adjustments: [] })
  })
  it('slides before it shrinks', () => {
    const { windows, adjustments } = fitWindows({ ...room, width: 2000 }, [win()])
    expect(windows[0]).toMatchObject({ x: 700, width: 1200 })
    expect(adjustments[0].message).toContain('moved to fit')
  })
  it('shrinks when sliding is not enough', () => {
    const { windows } = fitWindows({ ...room, width: 1500 }, [win({ width: 1800 })])
    expect(windows[0]).toMatchObject({ x: 100, width: 1300 })
  })
  it('lowers a window under a lower ceiling', () => {
    expect(fitWindows({ ...room, height: 2000 }, [win()]).windows[0]).toMatchObject({ sill: 740, height: 1200 })
  })
  it('fits four windows on the shortest wall without overlaps', () => {
    const row = [100, 1300, 2500, 3300].map((x, i) => win({ id: `w${i}`, x, width: i ? 900 : 300 }))
    const { windows } = fitWindows({ ...room, width: 1500 }, row)
    windows.forEach((w, i) => {
      expect(w.width).toBeGreaterThanOrEqual(249.9)
      if (i) expect(w.x - windows[i - 1].x - windows[i - 1].width).toBeGreaterThanOrEqual(99.9)
    })
    expect(windows[3].x + windows[3].width).toBeLessThanOrEqual(1400.1)
  })
  it('stops a dragged window at its neighbour', () => {
    const row = [win(), win({ id: 'w2', x: 3000, width: 600 })]
    expect(editWindow(room, row, 'w1', { x: 9999 })[0].x).toBe(1700)
  })
  it('refuses a fifth window, and a wall with no space', () => {
    const four = [100, 1000, 2000, 3000].map((x, i) => win({ id: `w${i}`, x, width: 300 }))
    expect(placeNewWindow(room, four, 'back', 'sash', 'n')).toBeNull()
    expect(placeNewWindow(room, [win({ x: 100, width: 3800 })], 'back', 'sash', 'n')).toBeNull()
  })
})

describe('curtain layout', () => {
  it('hangs the rail from overhang and rise', () => {
    const [c] = resolve({}).curtains
    expect(c).toMatchObject({ railLeft: 1200, railRight: 2800, railWidth: 1600, railY: 2250, panelWidth: 1600, fullness: 2 })
    expect(c.hem).toBe(10)
    expect(c.drop).toBe(2250 + HEADER - 10)
  })
  it('stops at the ceiling and the corner, and says so', () => {
    const [c] = resolve({ windows: [win({ x: 150 })], curtains: [curtain({ rise: 900 })] }).curtains
    expect(c.rise).toEqual({ value: 245, limitedBy: 'the ceiling' })
    expect(c.overhangLeft).toEqual({ value: 100, limitedBy: 'the corner' })
  })
  it('never overlaps neighbouring poles', () => {
    const [a, b] = resolve({
      windows: [win({ x: 500 }), win({ id: 'w2', x: 2000 })],
      curtains: [curtain({ overhangRight: 600 }), curtain({ id: 'c2', windowIds: ['w2'], overhangLeft: 50 })],
    }).curtains
    expect(a.overhangRight.limitedBy).toBe('the next curtain')
    expect(b.overhangLeft).toEqual({ value: 50, limitedBy: null })
    expect(b.railLeft - a.railRight).toBeGreaterThanOrEqual(2 * FINIAL)
  })
  it('keeps curtains on adjoining walls clear of each other', () => {
    const [a, b] = resolve({
      windows: [win({ x: 2500 }), win({ id: 'w2', wall: 'right', x: 300 })],
      curtains: [curtain({ overhangRight: 400 }), curtain({ id: 'c2', windowIds: ['w2'], overhangLeft: 400 })],
    }).curtains
    expect(4000 - a.railRight - FINIAL).toBeGreaterThanOrEqual(REACH)
    expect(b.railLeft - FINIAL).toBeGreaterThanOrEqual(REACH)
    expect(a.overhangRight.limitedBy).toBe('the curtain around the corner')
  })
  it('measures a combined curtain from the highest top and lowest sill', () => {
    const [c] = resolve({
      windows: [win({ x: 200, sill: 0, height: 2100 }), win({ id: 'w2', x: 1600, height: 1100 })],
      curtains: [curtain({ windowIds: ['w1', 'w2'], rise: 100, lengthStyle: 'sill' })],
    }).curtains
    expect(c.railY).toBe(2200)
    expect(c.lengthStyles).not.toContain('sill')
    expect(c.lengthStyle).toBe('floor')
  })
  it('keeps an entered size when the window changes', () => {
    const own = curtain({ sizing: 'own', panelWidth: 1170, drop: 2290 })
    const a = resolve({ curtains: [own] }).curtains[0]
    const b = resolve({ curtains: [own], windows: [win({ width: 1800 })] }).curtains[0]
    expect([b.panelWidth, b.drop]).toEqual([a.panelWidth, a.drop])
    expect(b.fullness).toBeLessThan(a.fullness)
  })
})

describe('fit', () => {
  const fit = (p: Partial<Curtain>) =>
    assessFit(resolve({ curtains: [curtain({ overhangLeft: 150, overhangRight: 150, sizing: 'own', drop: 2285, ...p })] }).curtains[0])
  it('spots a curtain that cannot close', () => {
    expect(fit({ arrangement: 'single-left', panelWidth: 1400 }).width).toEqual({ tone: 'problem', code: 'gap', gap: 100 })
  })
  it('grades fullness', () => {
    expect(fit({ panelWidth: 900 }).width.code).toBe('flat')
    expect(fit({ panelWidth: 1170 }).width.code).toBe('good')
    expect(fit({ panelWidth: 2300 }).width.code).toBe('very-full')
  })
  it('describes where the hem lands', () => {
    expect(fit({ drop: 2285 }).length.code).toBe('clears-floor')
    expect(fit({ drop: 2255 }).length).toMatchObject({ code: 'above-floor', amount: 40 })
    expect(fit({ drop: 2415 }).length).toMatchObject({ code: 'puddles', amount: 120 })
    expect(fit({ drop: 1200 }).length).toMatchObject({ code: 'short-of-glass', amount: 195 })
  })
  it('measures glass hidden by the open stack', () => {
    const f = fit({ overhangLeft: 0, overhangRight: 400, panelWidth: 1500 })
    expect(f.open.left).toBeCloseTo(195)
    expect(f.open.right).toBe(0)
  })
})

describe('folds', () => {
  const cases = [400, 1170, 1600, 4800].flatMap((flat) => [0.13, 0.3, 0.5, 0.8, 1].map((r) => [flat, r] as const))
  it.each(cases)('panel %d hung at %d keeps its true size and clears the wall', (flat, ratio) => {
    const { x, z } = foldLine(flat, flat * ratio)
    let length = 0
    for (let i = 1; i < x.length; i++) length += Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1])
    expect(length).toBeCloseTo(flat, 0)
    expect(Math.abs(x[x.length - 1] - flat * ratio)).toBeLessThan(flat * 0.005)
    expect(Math.min(...z)).toBeGreaterThan(-PROJECTION)
    expect(PROJECTION + Math.max(...z)).toBeLessThan(REACH)
  })
  it('opens to a narrow stack', () => {
    const [c] = resolve({}).curtains
    const [left, right] = panelSpans(c, 1)
    expect(left.right - left.left).toBeCloseTo(stackWidth(1600, 'semi-transparent'))
    expect(panelSpans(c, 0)[0].right).toBe(panelSpans(c, 0)[1].left)
    expect(right.right).toBe(c.railRight)
  })
})
