export const STEPS = 16
export const PATTERNS = ["A1", "A2", "A3", "A4"] as const
export const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const
export const GLOBAL_PRESETS = [
  "INIT 00",
  "Industrial Acid 01",
  "Dark Techno 02",
  "Minimal Pulse 03",
  "Neon Trance 04",
  "EBM Stomp 05",
  "Acid Trance 06",
  "Electro Machine 07",
  "Cyber Industrial 08",
  "Hypnotic Dub 09",
  "Rave Anthem 10",
] as const
export const KIT_PIECES = ["Kick", "Snare", "Clap", "CH", "OH", "Rim", "Tom", "Crash"] as const
export const WAVEFORMS = ["Saw", "Square", "Sine", "Triangle"] as const

export const TRACK_PRESETS = {
  drums: [
    "Classic Kit",
    "Industrial Kit",
    "Minimal Kit",
    "Sub Punch",
    "Warehouse Kit",
    "Trance Drive",
    "Foundry Kit",
    "Stomp Kit",
    "Acid Machine",
    "Dub Chamber",
  ],
  bass: [
    "Sub Acid",
    "Deep Sub",
    "Gritty Saw",
    "Dark Acid",
    "Warehouse Roll",
    "Trance Pulse",
    "Foundry Grind",
    "EBM Octave",
    "Neon Acid",
    "Dub Pressure",
  ],
  synth1: [
    "Acid Lead",
    "Sharp Stab",
    "Detuned Lead",
    "Arp Pluck",
    "Trance Beam",
    "EBM Spike",
    "Acid Needle",
    "Electro Blip",
    "Dub Phrase",
    "Industrial Razor",
  ],
  synth2: [
    "Dark Pad",
    "Cold Strings",
    "Industrial Drone",
    "Glass Pad",
    "Trance Wash",
    "EBM Night",
    "Acid Haze",
    "Electro Shimmer",
    "Dub Fog",
    "Foundry Ash",
  ],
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

const CLASSIC_KIT: Record<KitPiece, Pick<DrumVoice, "level" | "tune" | "decay">> = {
  Kick: { level: 78, tune: 0, decay: 42 },
  Snare: { level: 72, tune: 0, decay: 48 },
  Clap: { level: 68, tune: 0, decay: 46 },
  CH: { level: 62, tune: 0, decay: 28 },
  OH: { level: 60, tune: 0, decay: 52 },
  Rim: { level: 64, tune: 0, decay: 32 },
  Tom: { level: 70, tune: 0, decay: 50 },
  Crash: { level: 58, tune: 0, decay: 70 },
}

function drumVoice(piece: KitPiece): DrumVoice {
  return { steps: bits(), accents: bits(), ...CLASSIC_KIT[piece] }
}

function drumPattern(): DrumPattern {
  const voices = {} as Record<KitPiece, DrumVoice>
  for (const piece of KIT_PIECES) voices[piece] = drumVoice(piece)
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
    preset: "INIT 00",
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
      cutoff: 22,
      resonance: 72,
      envMod: 78,
      decay: 28,
      patterns: patterns(synthPattern),
    },
    synth1: {
      ...shell("Acid Lead"),
      waveform: "Saw",
      tune: 0,
      cutoff: 32,
      resonance: 68,
      envMod: 74,
      decay: 36,
      patterns: patterns(synthPattern),
    },
    synth2: {
      ...shell("Dark Pad"),
      waveform: "Saw",
      tune: 0,
      cutoff: 26,
      resonance: 18,
      envMod: 22,
      decay: 78,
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
