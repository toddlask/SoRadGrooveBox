import { MIDI_PPQ, type MidiControl, type MidiNote } from "@/lib/export/midi"
import { droneLevel } from "@/lib/music/drone"
import { bassEvent, kitHits, playbackAt } from "@/lib/music/studio"
import { clampSwing } from "@/lib/music/timing"
import {
  PUNCH_VOICES,
  STEP_COUNT,
  WARM_VOICES,
  type BassId,
  type BassStep,
  type KitPattern,
  type StudioState,
  type VoiceSetting,
  type WarmVoice,
  type PunchVoice,
} from "@/lib/music/types"

const REST: BassStep = { midi: 36, gate: false, accent: false, slide: false }
const SIXTEENTH = MIDI_PPQ / 4

export const EXPORT_TRACKS = ["bassA", "bassB", "warm", "punch", "stack", "drone", "growl", "guitar"] as const
export type ExportTrack = (typeof EXPORT_TRACKS)[number]

const DRUM_NOTES: Record<WarmVoice | PunchVoice, number> = {
  kick: 36,
  snare: 38,
  clap: 39,
  hat: 42,
  openHat: 46,
  lowTom: 45,
  midTom: 47,
  highTom: 50,
  rim: 37,
  cowbell: 56,
  cymbal: 49,
  crash: 49,
  ride: 51,
}

export const TRACK_NAMES: Record<ExportTrack, string> = {
  stack: "Stack",
  drone: "Drone",
  growl: "Growl",
  guitar: "Guitar",
  bassA: "Bass A",
  bassB: "Bass B",
  warm: "Warm kit",
  punch: "Punch kit",
}

export function exportBars(state: StudioState): number[] {
  if (state.mode === "pattern") return [0]
  return Array.from({ length: state.loopBars }, (_, index) => state.loopStart + index)
}

export function stepTick(step: number, shuffle: number, swings: boolean): number {
  const base = step * SIXTEENTH
  if (!swings || step % 2 === 0) return base
  return base + Math.round(SIXTEENTH * clampSwing(shuffle) * 0.5)
}

type Held = { midi: number; tick: number; velocity: number }

function closeHeld(notes: MidiNote[], held: Held | null, tick: number, channel: number): null {
  if (!held) return null
  notes.push({
    midi: held.midi,
    tick: held.tick,
    duration: Math.max(1, tick - held.tick),
    velocity: held.velocity,
    channel,
  })
  return null
}

function collectBass(state: StudioState, line: BassId, bars: readonly number[]): MidiNote[] {
  const notes: MidiNote[] = []
  let held: Held | null = null
  let prior: BassStep | null = null
  bars.forEach((bar, index) => {
    const playing = playbackAt(state, bar)[line]
    for (let step = 0; step < STEP_COUNT; step += 1) {
      const tick = index * STEP_COUNT * SIXTEENTH + stepTick(step, state.shuffle, playing.pattern.shuffle)
      const current = playing.pattern.steps[step] ?? REST
      if (!playing.enabled) {
        held = closeHeld(notes, held, tick, 0)
        prior = REST
        continue
      }
      const event = bassEvent(current, prior)
      prior = current
      if (event.kind === "silent") {
        held = closeHeld(notes, held, tick, 0)
        continue
      }
      const same = held !== null && event.glide && held.midi === event.midi
      if (same) continue
      held = closeHeld(notes, held, tick, 0)
      held = { midi: event.midi, tick, velocity: event.accent ? 112 : 84 }
    }
  })
  closeHeld(notes, held, bars.length * STEP_COUNT * SIXTEENTH, 0)
  return notes
}

function collectVoices<V extends WarmVoice | PunchVoice>(
  state: StudioState,
  voices: readonly V[],
  play: (bar: number) => { enabled: boolean; pattern: KitPattern<V>; voices: Record<V, VoiceSetting> },
  bars: readonly number[],
): MidiNote[] {
  const notes: MidiNote[] = []
  bars.forEach((bar, index) => {
    const playing = play(bar)
    if (!playing.enabled) return
    const mutes = {} as Record<V, boolean>
    for (const voice of voices) mutes[voice] = playing.voices[voice].mute
    for (let step = 0; step < STEP_COUNT; step += 1) {
      const tick = index * STEP_COUNT * SIXTEENTH + stepTick(step, state.shuffle, playing.pattern.shuffle)
      for (const hit of kitHits(playing.pattern, voices, mutes, step)) {
        const base = hit.hit === "hard" ? 104 : 72
        notes.push({
          midi: DRUM_NOTES[hit.voice],
          tick,
          duration: SIXTEENTH / 2,
          velocity: Math.min(127, hit.accent ? base + 18 : base),
          channel: 9,
        })
      }
    }
  })
  return notes
}

function collectSteps(
  state: StudioState,
  steps: readonly BassStep[],
  enabled: boolean,
  channel: number,
  bars: readonly number[],
): MidiNote[] {
  if (!enabled) return []
  const notes: MidiNote[] = []
  let held: Held | null = null
  let prior: BassStep | null = null
  bars.forEach((_bar, index) => {
    for (let step = 0; step < STEP_COUNT; step += 1) {
      const tick = index * STEP_COUNT * SIXTEENTH + stepTick(step, state.shuffle, false)
      const current = steps[step] ?? REST
      const event = bassEvent(current, prior)
      prior = current
      if (event.kind === "silent") {
        held = closeHeld(notes, held, tick, channel)
        continue
      }
      if (held !== null && event.glide && held.midi === event.midi) continue
      held = closeHeld(notes, held, tick, channel)
      held = { midi: event.midi, tick, velocity: event.accent ? 114 : 86 }
    }
  })
  closeHeld(notes, held, bars.length * STEP_COUNT * SIXTEENTH, channel)
  return notes
}

function collectStack(state: StudioState, bars: readonly number[]): MidiNote[] {
  if (!state.stack.enabled) return []
  const notes: MidiNote[] = []
  let held: Held | null = null
  let prior: BassStep | null = null
  bars.forEach((_bar, index) => {
    for (let step = 0; step < STEP_COUNT; step += 1) {
      const tick = index * STEP_COUNT * SIXTEENTH + stepTick(step, state.shuffle, false)
      const current = state.stack.steps[step] ?? REST
      const event = bassEvent(current, prior)
      prior = current
      if (event.kind === "silent") {
        held = closeHeld(notes, held, tick, 4)
        continue
      }
      if (held !== null && event.glide && held.midi === event.midi) continue
      held = closeHeld(notes, held, tick, 4)
      held = { midi: event.midi, tick, velocity: event.accent ? 112 : 84 }
    }
  })
  closeHeld(notes, held, bars.length * STEP_COUNT * SIXTEENTH, 4)
  return notes
}

export function exportNotes(state: StudioState): Record<ExportTrack, MidiNote[]> {
  const bars = exportBars(state)
  return {
    bassA: collectBass(state, "bassA", bars),
    bassB: collectBass(state, "bassB", bars),
    warm: collectVoices(state, WARM_VOICES, (bar) => playbackAt(state, bar).warm, bars),
    punch: collectVoices(state, PUNCH_VOICES, (bar) => playbackAt(state, bar).punch, bars),
    stack: collectStack(state, bars),
    drone: [],
    growl: collectSteps(state, state.growl.steps, state.growl.enabled, 6, bars),
    guitar: collectSteps(state, state.guitar.steps, state.guitar.enabled, 7, bars),
  }
}

export function exportDroneControls(state: StudioState): MidiControl[] {
  const steps = state.drone.drift ? exportBars(state).length * STEP_COUNT : 1
  const controls: MidiControl[] = []
  for (let step = 0; step < steps; step += 1) {
    const phase = state.drone.phase + step * 0.08
    state.drone.home.forEach((home, index) => {
      controls.push({
        tick: step * SIXTEENTH,
        controller: 20 + index,
        value: Math.round((droneLevel(home, index, phase, state.drone.drift) / 100) * 127),
        channel: 5,
      })
    })
  }
  return controls
}
