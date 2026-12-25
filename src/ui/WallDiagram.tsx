import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import type { Mm, Window } from '../domain/types'
import { formatLength } from '../domain/units'
import {
  clamp,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  windowBounds,
  windowName,
  wallLength,
  type WindowPatch,
} from '../domain/windows'
import { getResolved, useResolved, useStore } from '../store'

type Grip = 'move' | 'nw' | 'ne' | 'sw' | 'se'

interface Drag {
  grip: Grip
  start: DOMPoint
  from: Window
}

const snap = (mm: Mm) => Math.round(mm / 10) * 10
/** Roughly how wide the diagram is on screen, used to keep handles and labels a steady size. */
const SCREEN_WIDTH = 350

export function WallDiagram() {
  const { room, windows } = useResolved()
  const wall = useStore((s) => s.wall)
  const unit = useStore((s) => s.unit)
  const windowId = useStore((s) => s.windowId)
  const selectWindow = useStore((s) => s.selectWindow)
  const editWindow = useStore((s) => s.editWindow)
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<Drag | null>(null)

  const length = wallLength(room, wall)
  const row = windows.filter((w) => w.wall === wall)
  const px = (length * 1.14) / SCREEN_WIDTH
  const pad = length * 0.07
  const padY = 24 * px

  const point = (e: PointerEvent) =>
    new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())

  const begin = (e: PointerEvent, id: string, grip: Grip) => {
    e.stopPropagation()
    // Finish any half-typed measurement first, while its own window is still selected.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    const from = getResolved().windows.find((w) => w.id === id)
    if (!from) return
    e.currentTarget.setPointerCapture(e.pointerId)
    selectWindow(from.id)
    drag.current = { grip, start: point(e), from }
  }

  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const p = point(e)
    const dx = p.x - d.start.x
    const dy = d.start.y - p.y
    const { from } = d
    if (d.grip === 'move') {
      let x = snap(from.x + dx)
      const centred = (length - from.width) / 2
      if (Math.abs(x - centred) < 8 * px) x = centred
      editWindow(from.id, { x, sill: Math.max(0, snap(from.sill + dy)) })
      return
    }
    const [lo, hi] = windowBounds(room, windows, from)
    const patch: WindowPatch = {}
    const right = from.x + from.width
    const top = from.sill + from.height
    if (d.grip.endsWith('w')) {
      patch.x = clamp(snap(from.x + dx), lo, right - MIN_WINDOW_WIDTH)
      patch.width = right - patch.x
    } else {
      patch.width = clamp(snap(from.width + dx), MIN_WINDOW_WIDTH, hi - from.x)
    }
    if (d.grip.startsWith('s')) {
      patch.sill = clamp(snap(from.sill + dy), 0, top - MIN_WINDOW_HEIGHT)
      patch.height = top - patch.sill
    } else {
      patch.height = snap(from.height + dy)
    }
    editWindow(from.id, patch)
  }

  const end = () => {
    drag.current = null
  }

  const nudge = (e: KeyboardEvent, w: Window) => {
    const by = e.shiftKey ? 100 : 10
    const moves: Record<string, WindowPatch> = {
      ArrowLeft: { x: w.x - by },
      ArrowRight: { x: w.x + by },
      ArrowUp: { sill: w.sill + by },
      ArrowDown: { sill: Math.max(0, w.sill - by) },
    }
    if (!moves[e.key]) return
    e.preventDefault()
    editWindow(w.id, moves[e.key])
  }

  const y = (mm: Mm) => room.height - mm
  const text = { fontSize: 11.5 * px }

  return (
    <svg
      ref={svg}
      className="diagram"
      viewBox={`${-pad} ${-8 * px} ${length + pad * 2} ${room.height + padY + 8 * px}`}
      role="group"
      aria-label="Wall seen from inside the room. Drag windows to move them, or use the arrow keys."
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <rect className="wall" x={0} y={0} width={length} height={room.height} />
      <line className="floor" x1={-pad} x2={length + pad} y1={room.height} y2={room.height} />
      {row.length === 0 && (
        <text className="empty" x={length / 2} y={room.height / 2} fontSize={13 * px} textAnchor="middle">
          No windows on this wall
        </text>
      )}
      {row.map((w) => {
        const selected = w.id === windowId
        const cx = w.x + w.width / 2
        // Measure to whatever is nearest on each side: a neighbouring window or the corner.
        const from = Math.max(0, ...row.filter((o) => o.x < w.x).map((o) => o.x + o.width))
        const to = Math.min(length, ...row.filter((o) => o.x > w.x).map((o) => o.x))
        const spaceLeft = w.x - from
        const spaceRight = to - w.x - w.width
        const divisions = w.style === 'sash' ? 1 : Math.max(w.width > 700 ? 2 : 1, Math.round(w.width / 900))
        return (
          <g key={w.id} className={selected ? 'window selected' : 'window'}>
            <g
              tabIndex={0}
              role="button"
              aria-pressed={selected}
              aria-label={`${windowName(w, windows)}, ${formatLength(w.width, unit)} by ${formatLength(w.height, unit)}`}
              onPointerDown={(e) => begin(e, w.id, 'move')}
              onFocus={() => selectWindow(w.id)}
              onKeyDown={(e) => nudge(e, w)}
            >
              <rect x={w.x} y={y(w.sill + w.height)} width={w.width} height={w.height} />
              {Array.from({ length: divisions - 1 }, (_, i) => (
                <line key={i} x1={w.x + (w.width * (i + 1)) / divisions} x2={w.x + (w.width * (i + 1)) / divisions} y1={y(w.sill + w.height)} y2={y(w.sill)} />
              ))}
              {w.style === 'sash' && (
                <line x1={w.x} x2={w.x + w.width} y1={y(w.sill + w.height / 2)} y2={y(w.sill + w.height / 2)} />
              )}
            </g>
            {selected && (
              <>
                <g className="dimension" pointerEvents="none">
                  <line x1={from} x2={w.x} y1={y(w.sill + w.height / 2)} y2={y(w.sill + w.height / 2)} />
                  <line x1={w.x + w.width} x2={to} y1={y(w.sill + w.height / 2)} y2={y(w.sill + w.height / 2)} />
                  {spaceLeft > 44 * px && (
                    <text {...text} x={(from + w.x) / 2} y={y(w.sill + w.height / 2) - 5 * px} textAnchor="middle">
                      {formatLength(spaceLeft, unit)}
                    </text>
                  )}
                  {spaceRight > 44 * px && (
                    <text {...text} x={(to + w.x + w.width) / 2} y={y(w.sill + w.height / 2) - 5 * px} textAnchor="middle">
                      {formatLength(spaceRight, unit)}
                    </text>
                  )}
                  {w.sill > 30 * px && (
                    <>
                      <line x1={cx} x2={cx} y1={y(w.sill)} y2={room.height} />
                      <text {...text} x={cx + 6 * px} y={y(w.sill / 2) + 4 * px}>
                        {formatLength(w.sill, unit)}
                      </text>
                    </>
                  )}
                </g>
                {(['nw', 'ne', 'sw', 'se'] as const).map((grip) => {
                  const hx = grip.endsWith('w') ? w.x : w.x + w.width
                  const hy = grip.startsWith('n') ? y(w.sill + w.height) : y(w.sill)
                  return (
                    <g key={grip} className={`grip ${grip}`} onPointerDown={(e) => begin(e, w.id, grip)}>
                      <circle className="target" cx={hx} cy={hy} r={16 * px} />
                      <circle cx={hx} cy={hy} r={5.5 * px} />
                    </g>
                  )
                })}
              </>
            )}
          </g>
        )
      })}
      <text className="scale" fontSize={11.5 * px} x={length / 2} y={room.height + 17 * px} textAnchor="middle">
        {formatLength(length, unit)}
      </text>
    </svg>
  )
}
