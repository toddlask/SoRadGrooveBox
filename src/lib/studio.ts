export const STEPS = 16
export const PATTERNS = ["A1", "A2", "A3", "A4"] as const
export const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const
export const GLOBAL_PRESETS = [
  "Industrial Acid 01",
  "Dark Techno 02",
  "Minimal Pulse 03",
  "Init",
] as const
export const KIT_PIECES = ["Kick", "Snare", "Clap", "CH", "OH", "Rim", "Tom", "Crash"] as const
export const WAVEFORMS = ["Saw", "Square", "Sine", "Triangle"] as const

export const TRACK_PRESETS = {
  drums: ["Classic Kit", "Industrial Kit", "Minimal Kit", "Sub Punch"],
  bass: ["Sub Acid", "Deep Sub", "Gritty Saw", "Dark Acid"],
  synth1: ["Acid Lead", "Sharp Stab", "Detuned Lead", "Arp Pluck"],
  synth2: ["Dark Pad", "Cold Strings", "Industrial Drone", "Glass Pad"],
} as const

export type PatternId = (typeof PATTERNS)[number]
export type Note = (typeof NOTES)[number]
export type KitPiece = (typeof KIT_PIECES)[number]
export type Waveform = (typeof WAVEFORMS)[number]
export type SynthId = "bass" | "synth1" | "synth2"
export type TrackId = "drums" | SynthId

export interface DrumVoice {
  steps: boolean[]
  accents: boolean[]
  level: number
  tune: number
  decay: number
}

export interface DrumPattern {
  voices: Record<KitPiece, DrumVoice>
}

export interface SynthPattern {
  steps: boolean[]
  notes: Note[]
  ties: boolean[]
}

export interface TrackShell {
  preset: string
  pattern: PatternId
  swing: number
  mute: boolean
  solo: boolean
  volume: number
}

export interface DrumTrack extends TrackShell {
  kit: KitPiece
  patterns: Record<PatternId, DrumPattern>
}

export interface SynthTrack extends TrackShell {
  waveform: Waveform
  tune: number
  cutoff: number
  resonance: number
  envMod: number
  decay: number
  patterns: Record<PatternId, SynthPattern>
}

export interface StudioState {
  preset: string
  loop: boolean
  playing: boolean
  bpm: number
  volume: number
  muted: boolean
  playhead: number
  drums: DrumTrack
  bass: SynthTrack
  synth1: SynthTrack
  synth2: SynthTrack
}

function bits(fill = false): boolean[] {
  return Array.from({ length: STEPS }, () => fill)
}

function ties(): boolean[] {
  return Array.from({ length: STEPS - 1 }, () => false)
}

function notes(): Note[] {
  return Array.from({ length: STEPS }, () => "C")
}

function drumVoice(): DrumVoice {
  return { steps: bits(), accents: bits(), level: 70, tune: 0, decay: 50 }
}

function drumPattern(): DrumPattern {
  const voices = {} as Record<KitPiece, DrumVoice>
  for (const piece of KIT_PIECES) voices[piece] = drumVoice()
  return { voices }
}

function synthPattern(): SynthPattern {
  return { steps: bits(), notes: notes(), ties: ties() }
}

function patterns<T>(make: () => T): Record<PatternId, T> {
  return { A1: make(), A2: make(), A3: make(), A4: make() }
}

function shell(preset: string): TrackShell {
  return {
    preset,
    pattern: "A1",
    swing: 0,
    mute: false,
    solo: false,
    volume: 70,
  }
}

export function createStudio(): StudioState {
  return {
    preset: "Industrial Acid 01",
    loop: true,
    playing: false,
    bpm: 130,
    volume: 70,
    muted: false,
    playhead: 0,
    drums: { ...shell("Classic Kit"), kit: "Kick", patterns: patterns(drumPattern) },
    bass: {
      ...shell("Sub Acid"),
      waveform: "Saw",
      tune: 0,
      cutoff: 28,
      resonance: 0,
      envMod: 28,
      decay: 10,
      patterns: patterns(synthPattern),
    },
    synth1: {
      ...shell("Acid Lead"),
      waveform: "Saw",
      tune: 0,
      cutoff: 28,
      resonance: 0,
      envMod: 28,
      decay: 10,
      patterns: patterns(synthPattern),
    },
    synth2: {
      ...shell("Dark Pad"),
      waveform: "Saw",
      tune: 0,
      cutoff: 28,
      resonance: 0,
      envMod: 28,
      decay: 10,
      patterns: patterns(synthPattern),
    },
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function randomBits(): boolean[] {
  return Array.from({ length: STEPS }, () => Math.random() > 0.55)
}

export function randomNote(): Note {
  return NOTES[Math.floor(Math.random() * NOTES.length)]
}
