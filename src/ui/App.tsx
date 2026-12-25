import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { STEPS, useResolved, useSelectedCurtain, useStore, type Step } from '../store'
import { CurtainStep, groupName } from './CurtainStep'
import { OpenSlider } from './fields'
import { RoomStep } from './RoomStep'
import { WindowStep } from './WindowStep'

const Scene = lazy(() => import('../scene/Scene'))

const STEP_NAMES: Record<Step, string> = { room: 'Room', windows: 'Windows', curtains: 'Curtains', view: 'View' }

function hasWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return gl !== null
  } catch {
    return false
  }
}

export function App() {
  const step = useStore((s) => s.step)
  const goTo = useStore((s) => s.goTo)
  const dirty = useStore((s) => s.dirty)
  const night = useStore((s) => s.night)
  const [supported] = useState(hasWebGL)
  const content = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would take for a clean-up.
    content.current?.scrollTo(0, 0)
  }, [step])

  const index = STEPS.indexOf(step)
  return (
    <div className="app" data-step={step} data-night={night}>
      <main className="stage">
        {supported ? (
          <Suspense fallback={<p className="loading">Preparing your room…</p>}>
            <Scene />
          </Suspense>
        ) : (
          <p className="loading">
            This page needs WebGL to draw your room, and it isn’t available here. Try an up-to-date browser, or turn on hardware
            acceleration in its settings.
          </p>
        )}
        <SceneControls />
        {step === 'view' && <ViewBar />}
      </main>

      {step !== 'view' && (
        <aside className="panel" aria-label="Design controls">
          <div className="top">
            <div className="brand">
              <h1>Drapery Visualiser</h1>
              <UnitToggle />
            </div>
            <nav aria-label="Steps">
              <ol>
                {STEPS.map((s, i) => (
                  <li key={s}>
                    <button type="button" aria-current={s === step ? 'step' : undefined} data-done={i < index} onClick={() => goTo(s)}>
                      <span>{i + 1}</span>
                      {STEP_NAMES[s]}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          </div>
          <div className="content" ref={content}>
            <Adjustments />
            {step === 'room' && <RoomStep />}
            {step === 'windows' && <WindowStep />}
            {step === 'curtains' && <CurtainStep />}
          </div>
          <footer>
            {index > 0 && (
              <button type="button" className="secondary" onClick={() => goTo(STEPS[index - 1])}>
                Back
              </button>
            )}
            <button type="button" className="primary" onClick={() => goTo(STEPS[index + 1])}>
              {step === 'curtains' ? 'View the room' : `Next: ${STEP_NAMES[STEPS[index + 1]].toLowerCase()}`}
            </button>
          </footer>
        </aside>
      )}
    </div>
  )
}

function UnitToggle() {
  const unit = useStore((s) => s.unit)
  const setUnit = useStore((s) => s.setUnit)
  return (
    <div className="toggle" role="group" aria-label="Units">
      <button type="button" aria-pressed={unit === 'cm'} onClick={() => setUnit('cm')}>
        cm
      </button>
      <button type="button" aria-pressed={unit === 'ft'} onClick={() => setUnit('ft')}>
        ft
      </button>
    </div>
  )
}

/** Tells the user when changing the room has moved or shrunk their windows. */
function Adjustments() {
  const { adjustments } = useResolved()
  if (adjustments.length === 0) return null
  return (
    <div className="notice" role="status">
      {adjustments.map((a) => (
        <p key={a.windowId}>{a.message}</p>
      ))}
    </div>
  )
}

function SceneControls() {
  const { camera, setCamera, night, setNight, step, setAllOpen } = useStore()
  const hasCurtains = useStore((s) => s.curtains.length > 0)
  return (
    <div className="scene-controls">
      <div className="toggle" role="group" aria-label="Camera">
        <button type="button" aria-pressed={camera === 'overview'} onClick={() => setCamera('overview')}>
          Overview
        </button>
        <button type="button" aria-pressed={camera === 'eye'} onClick={() => setCamera('eye')}>
          Eye level
        </button>
      </div>
      <div className="toggle" role="group" aria-label="Time of day">
        <button type="button" aria-pressed={!night} onClick={() => setNight(false)}>
          Day
        </button>
        <button type="button" aria-pressed={night} onClick={() => setNight(true)}>
          Night
        </button>
      </div>
      {step === 'curtains' && hasCurtains && (
        <div className="toggle all" role="group" aria-label="All curtains">
          <button type="button" onClick={() => setAllOpen(1)}>
            Open all
          </button>
          <button type="button" onClick={() => setAllOpen(0)}>
            Close all
          </button>
        </div>
      )}
    </div>
  )
}

function ViewBar() {
  const { goTo, setOpen, setAllOpen } = useStore()
  const { curtains, windows } = useResolved()
  const selected = useSelectedCurtain()
  const [chosen, setChosen] = useState(selected?.curtain.id)
  const r = curtains.find((c) => c.curtain.id === chosen) ?? curtains[0]
  return (
    <div className="view-bar">
      <button type="button" className="secondary" onClick={() => goTo('curtains')}>
        Edit
      </button>
      {r && (
        <>
          {curtains.length > 1 && (
            <select aria-label="Curtain to move" value={r.curtain.id} onChange={(e) => setChosen(e.target.value)}>
              {curtains.map((c) => (
                <option key={c.curtain.id} value={c.curtain.id}>
                  {groupName(c.windows, windows)}
                </option>
              ))}
            </select>
          )}
          <OpenSlider label="Open" value={r.curtain.open} onChange={(v) => setOpen(r.curtain.id, v)} />
          <div className="pair">
            <button type="button" className="primary" onClick={() => setAllOpen(1)}>
              {curtains.length > 1 ? 'Open all' : 'Open'}
            </button>
            <button type="button" className="primary" onClick={() => setAllOpen(0)}>
              {curtains.length > 1 ? 'Close all' : 'Close'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
