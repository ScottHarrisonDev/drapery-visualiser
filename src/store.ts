import { create } from 'zustand'
import { DEFAULT_SETTINGS, resolveDesign, type ResolvedCurtain, type ResolvedDesign } from './domain/curtains'
import type {
  Curtain,
  CurtainSettings,
  Design,
  Room,
  WallId,
  Window,
  WindowStyle,
} from './domain/types'
import type { Unit } from './domain/units'
import { clamp, editWindow, fitWindows, placeNewWindow, ROOM_LIMITS, windowsOnWall, type WindowPatch } from './domain/windows'

export const STEPS = ['room', 'windows', 'curtains', 'view'] as const
export type Step = (typeof STEPS)[number]
export type CameraView = 'overview' | 'eye'

interface State extends Design {
  step: Step
  unit: Unit
  wall: WallId
  windowId: string | null
  camera: CameraView
  night: boolean
  /** True once there is something to lose by leaving the page. */
  dirty: boolean
  /** New curtains start out like the last one edited. */
  template: CurtainSettings

  goTo(step: Step): void
  setUnit(unit: Unit): void
  setCamera(camera: CameraView): void
  setNight(night: boolean): void
  selectWall(wall: WallId): void
  selectWindow(id: string): void
  setRoom(patch: Partial<Room>): void
  addWindow(style: WindowStyle): void
  editWindow(id: string, patch: WindowPatch): void
  removeWindow(id: string): void
  editCurtain(id: string, patch: Partial<CurtainSettings>): void
  addCurtain(windowId: string): void
  removeCurtain(id: string): void
  /** Joins this window's curtain with the one over the next window to the right. */
  combine(windowId: string): void
  split(curtainId: string): void
  applyToAll(curtainId: string): void
  setOpen(id: string, open: number): void
  setAllOpen(open: number): void
}

let nextId = 1
const newId = (kind: string) => `${kind}${nextId++}`

const settingsOf = (c: Curtain): CurtainSettings => {
  const { id: _id, windowIds: _windowIds, open: _open, ...settings } = c
  return settings
}

const curtainFor = (windowIds: string[], settings: CurtainSettings, open = 0): Curtain => ({
  ...settings,
  id: newId('curtain'),
  windowIds,
  open,
})

const firstWindow: Window = {
  id: newId('window'),
  wall: 'back',
  style: 'casement',
  x: 1400,
  width: 1200,
  height: 1200,
  sill: 900,
}

export const useStore = create<State>()((set, get) => {
  /** Windows as currently fitted to the room: edits always start from what the user can see. */
  const fitted = () => fitWindows(get().room, get().windows).windows
  const change = (patch: Partial<State>) => set({ ...patch, dirty: true })

  return {
    room: { width: 4000, depth: 3500, height: 2400, wallColour: '#efeeea', floor: 'oak' },
    windows: [firstWindow],
    curtains: [curtainFor([firstWindow.id], DEFAULT_SETTINGS, 0.35)],
    step: 'room',
    unit: 'cm',
    wall: 'back',
    windowId: firstWindow.id,
    camera: 'overview',
    night: false,
    dirty: false,
    template: DEFAULT_SETTINGS,

    goTo: (step) => {
      const { windowId, windows } = get()
      const selected = windows.find((w) => w.id === windowId) ?? windows[0]
      set({
        step,
        ...(step === 'curtains' && selected ? { windowId: selected.id, wall: selected.wall } : {}),
      })
    },
    setUnit: (unit) => set({ unit }),
    setCamera: (camera) => set({ camera }),
    setNight: (night) => set({ night }),

    selectWall: (wall) => {
      const row = windowsOnWall(get().windows, wall)
      set({ wall, windowId: row[0]?.id ?? null })
    },
    selectWindow: (id) => {
      const w = get().windows.find((x) => x.id === id)
      if (w) set({ windowId: id, wall: w.wall })
    },

    setRoom: (patch) => {
      const room = { ...get().room, ...patch }
      for (const key of ['width', 'depth', 'height'] as const) {
        room[key] = clamp(room[key], ROOM_LIMITS[key][0], ROOM_LIMITS[key][1])
      }
      change({ room })
    },

    addWindow: (style) => {
      const { room, wall, curtains, template } = get()
      const windows = fitted()
      const added = placeNewWindow(room, windows, wall, style, newId('window'))
      if (!added) return
      const all = [...windows, added]
      const row = windowsOnWall(all, wall)
      const i = row.findIndex((w) => w.id === added.id)
      // A window dropped between two that share a curtain joins that curtain.
      const around = curtains.find(
        (c) =>
          i > 0 &&
          i < row.length - 1 &&
          c.windowIds.includes(row[i - 1].id) &&
          c.windowIds.includes(row[i + 1].id),
      )
      change({
        windows: all,
        windowId: added.id,
        curtains: around
          ? curtains.map((c) =>
              c === around ? { ...c, windowIds: [...c.windowIds, added.id] } : c,
            )
          : [...curtains, curtainFor([added.id], template)],
      })
    },
    editWindow: (id, patch) => change({ windows: editWindow(get().room, fitted(), id, patch) }),
    removeWindow: (id) => {
      const { curtains, wall } = get()
      const windows = fitted().filter((w) => w.id !== id)
      change({
        windows,
        windowId: windowsOnWall(windows, wall)[0]?.id ?? null,
        curtains: curtains
          .map((c) => ({ ...c, windowIds: c.windowIds.filter((w) => w !== id) }))
          .filter((c) => c.windowIds.length > 0),
      })
    },

    editCurtain: (id, patch) => {
      const curtains = get().curtains.map((c) => (c.id === id ? { ...c, ...patch } : c))
      const edited = curtains.find((c) => c.id === id)
      if (edited) change({ curtains, template: settingsOf(edited) })
    },
    addCurtain: (windowId) =>
      change({ curtains: [...get().curtains, curtainFor([windowId], get().template)] }),
    removeCurtain: (id) => change({ curtains: get().curtains.filter((c) => c.id !== id) }),

    combine: (windowId) => {
      const { curtains, template } = get()
      const windows = fitted()
      const from = windows.find((w) => w.id === windowId)
      if (!from) return
      const left = curtains.find((c) => c.windowIds.includes(windowId))
      const leftIds = left?.windowIds ?? [windowId]
      const row = windowsOnWall(windows, from.wall)
      const last = Math.max(...leftIds.map((id) => row.findIndex((w) => w.id === id)))
      const next = row[last + 1]
      if (!next) return
      const right = curtains.find((c) => c.windowIds.includes(next.id))
      const base = left ?? right ?? curtainFor([], template)
      change({
        curtains: [
          ...curtains.filter((c) => c !== left && c !== right),
          { ...base, windowIds: [...leftIds, ...(right?.windowIds ?? [next.id])] },
        ],
      })
    },
    split: (curtainId) => {
      const { curtains } = get()
      const c = curtains.find((x) => x.id === curtainId)
      if (!c) return
      change({
        curtains: [
          ...curtains.filter((x) => x !== c),
          ...c.windowIds.map((id) => curtainFor([id], settingsOf(c), c.open)),
        ],
      })
    },
    applyToAll: (curtainId) => {
      const from = get().curtains.find((c) => c.id === curtainId)
      if (!from) return
      const { colour, opacity, finish, sizing, fullness, lengthStyle, drop } = from
      const shared =
        sizing === 'recommend'
          ? { colour, opacity, finish, sizing, fullness, lengthStyle, ...(lengthStyle === 'custom' ? { drop } : {}) }
          : { colour, opacity, finish }
      change({ curtains: get().curtains.map((c) => ({ ...c, ...shared })) })
    },

    setOpen: (id, open) =>
      set({ curtains: get().curtains.map((c) => (c.id === id ? { ...c, open } : c)) }),
    setAllOpen: (open) => set({ curtains: get().curtains.map((c) => ({ ...c, open })) }),
  }
})

let cached: { key: Design; value: ResolvedDesign } | null = null

function resolved(s: Design): ResolvedDesign {
  const k = cached?.key
  if (!cached || k!.room !== s.room || k!.windows !== s.windows || k!.curtains !== s.curtains) {
    cached = {
      key: { room: s.room, windows: s.windows, curtains: s.curtains },
      value: resolveDesign(s),
    }
  }
  return cached.value
}

/** The design with every placement rule applied: what is drawn and what the controls show. */
export const useResolved = () => useStore(resolved)

/** The same, read on the spot: for event handlers that may run before the next render. */
export const getResolved = () => resolved(useStore.getState())

export const useSelectedCurtain = (): ResolvedCurtain | undefined => {
  const windowId = useStore((s) => s.windowId)
  return useResolved().curtains.find((r) => windowId && r.curtain.windowIds.includes(windowId))
}

if (import.meta.env.DEV) Object.assign(globalThis, { store: useStore })
