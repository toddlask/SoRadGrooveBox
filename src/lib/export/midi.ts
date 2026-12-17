export const MIDI_PPQ = 480

export type MidiNote = {
  midi: number
  tick: number
  duration: number
  velocity: number
  channel: number
}

export type MidiControl = {
  tick: number
  controller: number
  value: number
  channel: number
}

function writeVarLen(value: number): number[] {
  let buffer = value & 0x7f
  const bytes: number[] = []
  while ((value >>= 7) > 0) {
    buffer <<= 8
    buffer |= (value & 0x7f) | 0x80
  }
  while (true) {
    bytes.push(buffer & 0xff)
    if (buffer & 0x80) buffer >>= 8
    else break
  }
  return bytes
}

function textBytes(value: string): number[] {
  return Array.from(value).map((char) => char.charCodeAt(0) & 0x7f)
}

type Timed = { tick: number; order: number; data: number[] }

/** Format 0 Standard MIDI file, one track, with a tempo and the notes. */
export function encodeMidi(options: {
  name: string
  bpm: number
  notes: readonly MidiNote[]
  controls?: readonly MidiControl[]
}): Uint8Array {
  const events: Timed[] = [
    { tick: 0, order: 0, data: [0xff, 0x51, 0x03, ...tempoBytes(options.bpm)] },
    { tick: 0, order: 1, data: [0xff, 0x03, ...writeVarLen(options.name.length), ...textBytes(options.name)] },
  ]
  options.controls?.forEach((control) => {
    events.push({
      tick: Math.max(0, Math.round(control.tick)),
      order: 2,
      data: [0xb0 | (control.channel & 0x0f), control.controller & 0x7f, Math.max(0, Math.min(127, Math.round(control.value)))],
    })
  })
  options.notes.forEach((note, index) => {
    const start = Math.max(0, Math.round(note.tick))
    const end = start + Math.max(1, Math.round(note.duration))
    const channel = note.channel & 0x0f
    const velocity = Math.max(1, Math.min(127, Math.round(note.velocity)))
    events.push({
      tick: start,
      order: 3 + index,
      data: [0x90 | channel, note.midi & 0x7f, velocity],
    })
    events.push({
      tick: end,
      order: 2,
      data: [0x80 | channel, note.midi & 0x7f, 0],
    })
  })
  events.sort((a, b) => a.tick - b.tick || a.order - b.order)
  const track: number[] = []
  let cursor = 0
  for (const event of events) {
    track.push(...writeVarLen(event.tick - cursor), ...event.data)
    cursor = event.tick
  }
  track.push(...writeVarLen(0), 0xff, 0x2f, 0x00)
  const header = [
    0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x01,
    (MIDI_PPQ >> 8) & 0xff, MIDI_PPQ & 0xff,
  ]
  const length = track.length
  const trackHeader = [0x4d, 0x54, 0x72, 0x6b, (length >> 24) & 0xff, (length >> 16) & 0xff, (length >> 8) & 0xff, length & 0xff]
  return Uint8Array.from([...header, ...trackHeader, ...track])
}

function tempoBytes(bpm: number): number[] {
  const microseconds = Math.round(60_000_000 / Math.max(1, bpm))
  return [(microseconds >> 16) & 0xff, (microseconds >> 8) & 0xff, microseconds & 0xff]
}

function readVarLen(bytes: Uint8Array, offset: number): { value: number; next: number } {
  let value = 0
  let next = offset
  for (let guard = 0; guard < 4; guard += 1) {
    const byte = bytes[next] ?? 0
    next += 1
    value = (value << 7) | (byte & 0x7f)
    if ((byte & 0x80) === 0) break
  }
  return { value, next }
}

/** Note-ons paired with the following note-off of the same pitch and channel. */
export function readMidiNotes(bytes: Uint8Array): MidiNote[] {
  if (bytes.length < 22) throw new Error("MIDI file is too short")
  const header = String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0, bytes[2] ?? 0, bytes[3] ?? 0)
  if (header !== "MThd") throw new Error("Not a Standard MIDI file")
  let offset = 14
  const track = String.fromCharCode(bytes[offset] ?? 0, bytes[offset + 1] ?? 0, bytes[offset + 2] ?? 0, bytes[offset + 3] ?? 0)
  if (track !== "MTrk") throw new Error("MIDI file has no track")
  offset += 8
  let tick = 0
  let status = 0
  const open = new Map<string, { tick: number; velocity: number }>()
  const notes: MidiNote[] = []
  while (offset < bytes.length) {
    const delta = readVarLen(bytes, offset)
    offset = delta.next
    tick += delta.value
    let byte = bytes[offset] ?? 0
    if (byte === 0xff) {
      const type = bytes[offset + 1] ?? 0
      const length = readVarLen(bytes, offset + 2)
      offset = length.next + length.value
      if (type === 0x2f) break
      continue
    }
    if (byte & 0x80) {
      status = byte
      offset += 1
      byte = bytes[offset] ?? 0
    }
    const kind = status & 0xf0
    const channel = status & 0x0f
    if (kind === 0xc0 || kind === 0xd0) {
      offset += 1
      continue
    }
    const data1 = byte
    const data2 = bytes[offset + 1] ?? 0
    offset += 2
    if (kind !== 0x90 && kind !== 0x80) continue
    const key = `${channel}:${data1}`
    const noteOff = kind === 0x80 || data2 === 0
    if (!noteOff) {
      open.set(key, { tick, velocity: data2 })
      continue
    }
    const started = open.get(key)
    open.delete(key)
    if (!started) continue
    notes.push({
      midi: data1,
      tick: started.tick,
      duration: Math.max(1, tick - started.tick),
      velocity: started.velocity,
      channel,
    })
  }
  return notes.sort((a, b) => a.tick - b.tick || a.midi - b.midi)
}
