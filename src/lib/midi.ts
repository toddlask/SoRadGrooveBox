import { swingOffset } from "@/lib/audio/drums"
import {
  KIT_PIECES,
  NOTES,
  STEPS,
  type KitPiece,
  type Note,
  type StudioState,
  type SynthTrack,
} from "@/lib/studio"

const PPQ = 480
const STEP_TICKS = PPQ / 4

const DRUM_NOTES: Record<KitPiece, number> = {
  Kick: 36,
  Snare: 38,
  Clap: 39,
  CH: 42,
  OH: 46,
  Rim: 37,
  Tom: 45,
  Crash: 49,
}

type MidiEvent = { tick: number; bytes: number[] }

function vlq(value: number): number[] {
  const bytes = [value & 0x7f]
  let rest = value >> 7
  while (rest > 0) {
    bytes.unshift((rest & 0x7f) | 0x80)
    rest >>= 7
  }
  return bytes
}

function u16(value: number): number[] {
  return [(value >> 8) & 0xff, value & 0xff]
}

function u32(value: number): number[] {
  return [(value >> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
}

function chunk(tag: string, data: number[]): number[] {
  return [...tag.split("").map((char) => char.charCodeAt(0)), ...u32(data.length), ...data]
}

function trackChunk(events: MidiEvent[]): number[] {
  const sorted = [...events].sort((a, b) => a.tick - b.tick)
  const data: number[] = []
  let last = 0
  for (const event of sorted) {
    data.push(...vlq(event.tick - last), ...event.bytes)
    last = event.tick
  }
  data.push(...vlq(0), 0xff, 0x2f, 0x00)
  return chunk("MTrk", data)
}

function metaName(name: string): number[] {
  const chars = [...name].map((char) => char.charCodeAt(0))
  return [0xff, 0x03, chars.length, ...chars]
}

function stepTick(step: number, swing: number): number {
  const delay = swingOffset(step, 1, swing) * STEP_TICKS
  return Math.round(step * STEP_TICKS + delay)
}

function noteNumber(note: Note, octaveBase: number, tune: number): number {
  return clampMidi(octaveBase + NOTES.indexOf(note) + tune)
}

function clampMidi(value: number): number {
  return Math.max(0, Math.min(127, Math.round(value)))
}

function tempoTrack(bpm: number): number[] {
  const uspq = Math.round(60_000_000 / Math.max(1, bpm))
  return trackChunk([
    { tick: 0, bytes: metaName("Tempo") },
    { tick: 0, bytes: [0xff, 0x51, 0x03, (uspq >> 16) & 0xff, (uspq >> 8) & 0xff, uspq & 0xff] },
    { tick: 0, bytes: [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08] },
  ])
}

function drumTrack(state: StudioState): number[] {
  const events: MidiEvent[] = [{ tick: 0, bytes: metaName("Drums") }]
  const pattern = state.drums.patterns[state.drums.pattern]
  for (const piece of KIT_PIECES) {
    const voice = pattern.voices[piece]
    for (let step = 0; step < STEPS; step += 1) {
      if (!voice.steps[step]) continue
      const tick = stepTick(step, state.drums.swing)
      const velocity = voice.accents[step] ? 112 : 88
      events.push({ tick, bytes: [0x99, DRUM_NOTES[piece], velocity] })
      events.push({ tick: tick + 60, bytes: [0x89, DRUM_NOTES[piece], 0] })
    }
  }
  return trackChunk(events)
}

function synthTrack(name: string, track: SynthTrack, channel: number, octaveBase: number): number[] {
  const events: MidiEvent[] = [{ tick: 0, bytes: metaName(name) }]
  const pattern = track.patterns[track.pattern]
  const statusOn = 0x90 | channel
  const statusOff = 0x80 | channel
  let step = 0
  while (step < STEPS) {
    if (!pattern.steps[step]) {
      step += 1
      continue
    }
    const start = step
    let end = step
    while (end < STEPS - 1 && pattern.ties[end]) end += 1
    const startTick = stepTick(start, track.swing)
    const endTick = stepTick(end, track.swing) + STEP_TICKS
    const pitch = noteNumber(pattern.notes[start], octaveBase, track.tune)
    events.push({ tick: startTick, bytes: [statusOn, pitch, 100] })
    events.push({ tick: Math.max(startTick + 1, endTick), bytes: [statusOff, pitch, 0] })
    step = end + 1
  }
  return trackChunk(events)
}

export function exportMidi(state: StudioState): Uint8Array<ArrayBuffer> {
  const header = chunk("MThd", [...u16(1), ...u16(5), ...u16(PPQ)])
  const tracks = [
    tempoTrack(state.bpm),
    drumTrack(state),
    synthTrack("Bass", state.bass, 0, 36),
    synthTrack("Synth I", state.synth1, 1, 60),
    synthTrack("Synth II", state.synth2, 2, 48),
  ]
  const bytes = [...header, ...tracks.flat()]
  const out = new Uint8Array(new ArrayBuffer(bytes.length))
  out.set(bytes)
  return out
}

export function midiFilename(state: StudioState): string {
  return `sorad-groovebox-${state.bpm}bpm.mid`
}
