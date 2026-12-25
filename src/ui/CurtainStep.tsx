import { useEffect, useState } from 'react'
import {
  assessFit,
  DROP_LIMITS,
  FULLNESS_CHOICES,
  LENGTH_STYLES,
  OVERHANG_LIMITS,
  PANEL_WIDTH_LIMITS,
  RISE_LIMITS,
  type FitTone,
  type ResolvedCurtain,
} from '../domain/curtains'
import { FABRIC_COLOURS, POLE_FINISHES } from '../domain/palette'
import { WALL_NAMES, WALLS, type CurtainSettings, type PoleFinish, type Window } from '../domain/types'
import { formatLength, type Unit } from '../domain/units'
import { windowName, windowsOnWall, WINDOW_STYLES } from '../domain/windows'
import { useResolved, useSelectedCurtain, useStore } from '../store'
import { Choice, LengthField, OpenSlider, Section, Swatches } from './fields'

const FINISHES = Object.entries(POLE_FINISHES).map(([value, f]) => ({ value: value as PoleFinish, name: f.name, hex: f.hex }))
const COLOURS = FABRIC_COLOURS.map((c) => ({ value: c.id as string, name: c.name, hex: c.hex }))

/** "Casement + Sash, back wall" for a combined curtain. */
export function groupName(group: Window[], all: Window[]): string {
  if (group.length === 1) return windowName(group[0], all)
  return `${group.map((w) => WINDOW_STYLES[w.style].name).join(' + ')}, ${WALL_NAMES[group[0].wall].toLowerCase()}`
}

export function CurtainStep() {
  const { windows, curtains } = useResolved()
  const { windowId, selectWindow, addCurtain, goTo } = useStore()
  const selected = useSelectedCurtain()

  if (windows.length === 0) {
    return (
      <Section title="No windows yet">
        <p className="note">Curtains hang over windows, so add at least one first.</p>
        <button type="button" className="secondary" onClick={() => goTo('windows')}>
          Add a window
        </button>
      </Section>
    )
  }

  const groups = WALLS.flatMap((wall) =>
    windowsOnWall(windows, wall).flatMap((w) => {
      const r = curtains.find((c) => c.curtain.windowIds.includes(w.id))
      if (!r) return [{ id: w.id, windows: [w], bare: true }]
      return r.windows[0].id === w.id ? [{ id: w.id, windows: r.windows, bare: false }] : []
    }),
  )
  const bare = windows.find((w) => w.id === windowId)

  return (
    <>
      {groups.length > 1 && (
        <Section title="Window">
          <ul className="picker">
            {groups.map((g) => {
              const active = g.windows.some((w) => w.id === windowId)
              return (
                <li key={g.id}>
                  <button type="button" aria-pressed={active} onClick={() => selectWindow(g.id)}>
                    {groupName(g.windows, windows)}
                    {g.bare && <small>No curtain</small>}
                  </button>
                </li>
              )
            })}
          </ul>
        </Section>
      )}
      {selected ? (
        <CurtainEditor key={selected.curtain.id} r={selected} />
      ) : (
        bare && (
          <Section title="No curtain here">
            <p className="note">This window has been left bare.</p>
            <button type="button" className="secondary" onClick={() => addCurtain(bare.id)}>
              Add a curtain
            </button>
            <CombineButtons group={[bare]} />
          </Section>
        )
      )}
    </>
  )
}

function CombineButtons({ group }: { group: Window[] }) {
  const { windows } = useResolved()
  const combine = useStore((s) => s.combine)
  const row = windowsOnWall(windows, group[0].wall)
  const previous = row[row.findIndex((w) => w.id === group[0].id) - 1]
  const next = row[row.findIndex((w) => w.id === group[group.length - 1].id) + 1]
  return (
    <>
      {previous && (
        <button type="button" className="secondary" onClick={() => combine(previous.id)}>
          Share one curtain with the window on the left
        </button>
      )}
      {next && (
        <button type="button" className="secondary" onClick={() => combine(group[0].id)}>
          Share one curtain with the window on the right
        </button>
      )}
    </>
  )
}

function CurtainEditor({ r }: { r: ResolvedCurtain }) {
  const unit = useStore((s) => s.unit)
  const count = useStore((s) => s.curtains.length)
  const { editCurtain, setOpen, removeCurtain, split, applyToAll } = useStore()
  const [applied, setApplied] = useState(false)
  const { curtain } = r
  const edit = (patch: Partial<CurtainSettings>) => {
    setApplied(false)
    editCurtain(curtain.id, patch)
  }

  useEffect(() => {
    if (!applied) return
    const t = setTimeout(() => setApplied(false), 2500)
    return () => clearTimeout(t)
  }, [applied])

  return (
    <>
      <Section title="Curtain">
        <OpenSlider label="Open" value={curtain.open} onChange={(v) => setOpen(curtain.id, v)} />
        <Choice
          label="Opens"
          value={curtain.arrangement}
          options={[
            { value: 'pair', name: 'Middle' },
            { value: 'single-left', name: 'To left' },
            { value: 'single-right', name: 'To right' },
          ]}
          onChange={(arrangement) => edit({ arrangement })}
        />
        <Swatches label="Colour" value={curtain.colour} options={COLOURS} onChange={(colour) => edit({ colour })} />
        <Choice
          label="Fabric"
          value={curtain.opacity}
          options={[
            { value: 'semi-transparent', name: 'Semi-transparent' },
            { value: 'blackout', name: 'Blackout' },
          ]}
          onChange={(opacity) => edit({ opacity })}
        />
      </Section>

      <Section title="Pole" aside={`${formatLength(r.railWidth, unit)} wide`}>
        <LengthField label="Overhang, left" value={r.overhangLeft.value} limitedBy={r.overhangLeft.limitedBy} min={OVERHANG_LIMITS[0]} max={OVERHANG_LIMITS[1]} onChange={(overhangLeft) => edit({ overhangLeft })} />
        <LengthField label="Overhang, right" value={r.overhangRight.value} limitedBy={r.overhangRight.limitedBy} min={OVERHANG_LIMITS[0]} max={OVERHANG_LIMITS[1]} onChange={(overhangRight) => edit({ overhangRight })} />
        <LengthField label="Rise above window" value={r.rise.value} limitedBy={r.rise.limitedBy} min={RISE_LIMITS[0]} max={RISE_LIMITS[1]} onChange={(rise) => edit({ rise })} />
        <Swatches label="Finish" value={curtain.finish} options={FINISHES} onChange={(finish) => edit({ finish })} />
      </Section>

      <Section title="Size">
        <Choice
          label="How to size the curtain"
          hideLabel
          value={curtain.sizing}
          options={[
            { value: 'recommend', name: 'Recommend a size' },
            { value: 'own', name: 'I have a size' },
          ]}
          onChange={(sizing) =>
            // Start from the size on screen, so switching never makes the curtain jump.
            edit(sizing === 'own' ? { sizing, panelWidth: r.panelWidth, drop: r.drop } : { sizing })
          }
        />
        {curtain.sizing === 'recommend' ? (
          <>
            <Choice
              label="Fullness"
              value={curtain.fullness}
              options={FULLNESS_CHOICES.map((f) => ({ value: f.value as number, name: f.name, detail: `${f.value}×` }))}
              onChange={(fullness) => edit({ fullness })}
            />
            <Choice
              label="Length"
              columns={3}
              value={r.lengthStyle}
              options={LENGTH_STYLES.map((s) => ({ value: s.id, name: s.name, disabled: !r.lengthStyles.includes(s.id) }))}
              onChange={(lengthStyle) => edit(lengthStyle === 'custom' ? { lengthStyle, drop: r.drop } : { lengthStyle })}
            />
            {r.lengthStyle === 'custom' && (
              <LengthField label="Drop" value={r.drop} min={DROP_LIMITS[0]} max={DROP_LIMITS[1]} onChange={(drop) => edit({ drop })} />
            )}
            <p className="result">
              {r.panelCount === 1 ? 'One panel' : 'Two panels, each'} <b>{formatLength(r.panelWidth, unit)}</b> wide laid flat, with a{' '}
              <b>{formatLength(r.drop, unit)}</b> drop
            </p>
          </>
        ) : (
          <>
            <LengthField label="Width of each panel, laid flat" value={r.panelWidth} min={PANEL_WIDTH_LIMITS[0]} max={PANEL_WIDTH_LIMITS[1]} onChange={(panelWidth) => edit({ panelWidth })} />
            <LengthField label="Drop, top edge to hem" value={r.drop} min={DROP_LIMITS[0]} max={DROP_LIMITS[1]} onChange={(drop) => edit({ drop })} />
          </>
        )}
        <FitReport r={r} unit={unit} />
      </Section>

      <div className="actions">
        {count > 1 && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              applyToAll(curtain.id)
              setApplied(true)
            }}
          >
            {applied ? `Applied to all ${count} curtains` : 'Apply this look to all curtains'}
          </button>
        )}
        <CombineButtons group={r.windows} />
        {r.windows.length > 1 && (
          <button type="button" className="secondary" onClick={() => split(curtain.id)}>
            Give each window its own curtain
          </button>
        )}
        <button type="button" className="text danger" onClick={() => removeCurtain(curtain.id)}>
          Remove this curtain
        </button>
      </div>
    </>
  )
}

function FitReport({ r, unit }: { r: ResolvedCurtain; unit: Unit }) {
  const fit = assessFit(r)
  const len = (mm: number) => formatLength(mm, unit)
  const times = `${Number(r.fullness.toFixed(1))}×`

  const width = {
    gap: `Won’t close: ${len(fit.width.gap)} gap`,
    flat: `Closes, but will look flat (${times})`,
    good: `Good fullness (${times})`,
    'very-full': `Very full (${times})`,
  }[fit.width.code]

  const amount = len(fit.length.amount)
  const length = {
    'short-of-glass': `Stops ${amount} above the bottom of the window`,
    'at-sill': 'Ends level with the sill',
    'below-sill': `Hangs ${amount} below the sill`,
    'above-floor': `Ends ${amount} above the floor`,
    'clears-floor': 'Just clears the floor',
    breaks: `Rests on the floor with ${amount} to spare`,
    puddles: `Puddles on the floor by ${amount}`,
  }[fit.length.code]

  const { left, right } = fit.open
  const covers =
    left < 1 && right < 1
      ? 'Clears the glass when open'
      : Math.abs(left - right) < 5
        ? `Covers ${len(left)} of glass on each side when open`
        : `Covers glass when open: ${[left >= 1 && `${len(left)} left`, right >= 1 && `${len(right)} right`].filter(Boolean).join(', ')}`

  const rows: [FitTone, string, string][] = [
    [fit.width.tone, 'Width', width],
    [fit.length.tone, 'Length', length],
    [fit.open.tone, 'Open', covers],
  ]
  return (
    <dl className="fit" aria-live="polite" aria-label="How it fits">
      {rows.map(([tone, term, detail]) => (
        <div key={term} className={tone}>
          <dt>{term}</dt>
          <dd>{detail}</dd>
        </div>
      ))}
    </dl>
  )
}
