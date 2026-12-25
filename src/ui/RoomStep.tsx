import { FLOORS, WALL_COLOURS } from '../domain/palette'
import { ROOM_LIMITS } from '../domain/windows'
import { useStore } from '../store'
import { LengthField, Section, Swatches } from './fields'

export function RoomStep() {
  const room = useStore((s) => s.room)
  const setRoom = useStore((s) => s.setRoom)
  return (
    <>
      <Section title="Room size">
        {(
          [
            ['width', 'Width'],
            ['depth', 'Depth'],
            ['height', 'Ceiling height'],
          ] as const
        ).map(([key, label]) => (
          <LengthField
            key={key}
            label={label}
            value={room[key]}
            min={ROOM_LIMITS[key][0]}
            max={ROOM_LIMITS[key][1]}
            bare="ft"
            onChange={(mm) => setRoom({ [key]: mm })}
          />
        ))}
      </Section>
      <Section title="Finishes">
        <Swatches
          label="Walls"
          value={room.wallColour}
          options={WALL_COLOURS.map((c) => ({ value: c.hex as string, name: c.name, hex: c.hex }))}
          onChange={(wallColour) => setRoom({ wallColour })}
        />
        <Swatches
          label="Floor"
          value={room.floor}
          options={FLOORS.map((f) => ({ value: f.id, name: f.name, hex: f.hex }))}
          onChange={(floor) => setRoom({ floor })}
        />
      </Section>
    </>
  )
}
