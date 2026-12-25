import { WALL_NAMES, WALLS, type Mm, type WindowStyle } from '../domain/types'
import {
  MAX_WINDOWS_PER_WALL,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  placeNewWindow,
  TOP_MARGIN,
  WINDOW_STYLES,
  windowBounds,
  windowName,
} from '../domain/windows'
import { useResolved, useStore } from '../store'
import { Choice, LengthField, Section } from './fields'
import { WallDiagram } from './WallDiagram'

const STYLES = Object.entries(WINDOW_STYLES).map(([value, s]) => ({ value: value as WindowStyle, name: s.name }))

export function WindowStep() {
  const { room, windows } = useResolved()
  const { wall, windowId, selectWall, addWindow, editWindow, removeWindow } = useStore()
  const row = windows.filter((w) => w.wall === wall)
  const selected = row.find((w) => w.id === windowId)
  const full = row.length >= MAX_WINDOWS_PER_WALL
  const hasSpace = placeNewWindow(room, windows, wall, 'casement', '') !== null
  const [lo, hi] = selected ? windowBounds(room, windows, selected) : [0, 0]
  const maxTop = room.height - TOP_MARGIN

  /** Lowers the sill when a taller window would not otherwise fit, as widening one slides it along the wall. */
  const setHeight = (height: Mm) => {
    if (selected) editWindow(selected.id, { height, sill: Math.min(selected.sill, maxTop - height) })
  }

  return (
    <>
      <Section title="Wall">
        <Choice
          label="Wall"
          hideLabel
          value={wall}
          options={WALLS.map((w) => {
            const count = windows.filter((x) => x.wall === w).length
            return {
              value: w,
              name: WALL_NAMES[w].replace(' wall', ''),
              detail: count === 1 ? '1 window' : count ? `${count} windows` : 'None',
            }
          })}
          onChange={selectWall}
        />
        <WallDiagram />
        {selected && (
          <div key={selected.id} className="size" role="group" aria-label={`Size of ${windowName(selected, windows)}`}>
            <LengthField label="Width" value={selected.width} min={MIN_WINDOW_WIDTH} max={hi - lo} onChange={(width) => editWindow(selected.id, { width })} />
            <LengthField label="Height" value={selected.height} min={MIN_WINDOW_HEIGHT} max={maxTop} onChange={setHeight} />
          </div>
        )}
        <div className="add">
          <span id="add-label">Add a window</span>
          <div role="group" aria-labelledby="add-label">
            {STYLES.map((s) => (
              <button key={s.value} type="button" className="quiet" disabled={!hasSpace} onClick={() => addWindow(s.value)}>
                <StyleIcon style={s.value} />
                {s.name}
              </button>
            ))}
          </div>
          {!hasSpace && (
            <p className="hint">
              {full ? `A wall can have up to ${MAX_WINDOWS_PER_WALL} windows.` : 'There is no space left on this wall. Move or shrink a window to add another.'}
            </p>
          )}
        </div>
      </Section>

      {selected && (
        <Section
          key={selected.id}
          title={windowName(selected, windows)}
          aside={
            <button type="button" className="text danger" onClick={() => removeWindow(selected.id)}>
              Remove
            </button>
          }
        >
          <Choice label="Style" value={selected.style} options={STYLES} onChange={(style) => editWindow(selected.id, { style })} />
          <LengthField label="Sill height" value={selected.sill} min={0} max={maxTop - selected.height} onChange={(sill) => editWindow(selected.id, { sill })} />
          <LengthField label="Distance from left corner" value={selected.x} min={lo} max={hi - selected.width} onChange={(x) => editWindow(selected.id, { x })} />
        </Section>
      )}
    </>
  )
}

function StyleIcon({ style }: { style: WindowStyle }) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
      {style === 'casement' && <path d="M3 4.5h14v11H3zM10 4.5v11" />}
      {style === 'sash' && <path d="M5 2.5h10v15H5zM5 10h10" />}
      {style === 'patio' && <path d="M2.5 2.5h15v15h-15zM10 2.5v15M8 9v3M12 9v3" />}
    </svg>
  )
}
