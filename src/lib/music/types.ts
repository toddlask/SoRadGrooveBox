import type { DroneState } from "@/lib/music/drone"
import type { StackState } from "@/lib/music/stack"

export const STEP_COUNT = 16
export const SONG_LENGTH = 16

export const PATTERN_IDS = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"] as const
export type PatternId = (typeof PATTERN_IDS)[number]

export const PLAY_MODES = ["pattern", "song"] as const
export type PlayMode = (typeof PLAY_MODES)[number]

export const MACHINE_IDS = ["bassA", "bassB", "warm", "punch"] as const
export type MachineId = (typeof MACHINE_IDS)[number]
export type BassId = "bassA" | "bassB"
export type KitId = "warm" | "punch"

export const MACHINE_LABELS: Record<MachineId, string> = {
  bassA: "Bass A",
  bassB: "Bass B",
  warm: "Warm kit",
  punch: "Punch kit",
}

export const WARM_VOICES = [
  "kick",
  "snare",
  "clap",
  "hat",
  "openHat",
  "lowTom",
  "midTom",
  "highTom",
  "rim",
  "cowbell",
  "cymbal",
] as const
export type WarmVoice = (typeof WARM_VOICES)[number]

export const PUNCH_VOICES = [
  "kick",
  "snare",
  "clap",
  "hat",
  "openHat",
  "lowTom",
  "midTom",
  "highTom",
  "rim",
  "crash",
  "ride",
] as const
export type PunchVoice = (typeof PUNCH_VOICES)[number]

export const VOICE_LABELS: Record<WarmVoice | PunchVoice, string> = {
  kick: "Kick",
  snare: "Snare",
  clap: "Clap",
  hat: "Closed hat",
  openHat: "Open hat",
  lowTom: "Low tom",
  midTom: "Mid tom",
  highTom: "High tom",
  rim: "Rim",
  cowbell: "Cowbell",
  cymbal: "Cymbal",
  crash: "Crash",
  ride: "Ride",
}

export const VOICE_SHORT: Record<WarmVoice | PunchVoice, string> = {
  kick: "K",
  snare: "S",
  clap: "CP",
  hat: "CH",
  openHat: "OH",
  lowTom: "LT",
  midTom: "MT",
  highTom: "HT",
  rim: "RS",
  cowbell: "CB",
  cymbal: "CY",
  crash: "CR",
  ride: "RD",
}

export const HITS = ["off", "soft", "hard"] as const
export type Hit = (typeof HITS)[number]

export const BASS_WAVES = ["sawtooth", "square"] as const
export type BassWave = (typeof BASS_WAVES)[number]

export const FILTER_MODES = ["lowpass", "bandpass"] as const
export type FilterMode = (typeof FILTER_MODES)[number]

export const FILTER_TARGETS = ["off", "bassA", "bassB", "warm", "punch"] as const
export type FilterTarget = (typeof FILTER_TARGETS)[number]

export const FILTER_RHYTHMS = [
  "bar",
  "halves",
  "beats",
  "eighths",
  "sixteenths",
  "tresillo",
  "syncopated",
] as const
export type FilterRhythm = (typeof FILTER_RHYTHMS)[number]

export const FILTER_RHYTHM_LABELS: Record<FilterRhythm, string> = {
  bar: "Bar",
  halves: "Halves",
  beats: "Beats",
  eighths: "Eighths",
  sixteenths: "Sixteenths",
  tresillo: "Tresillo",
  syncopated: "Syncopated",
}

export const SCALE_IDS = [
  "minor",
  "major",
  "dorian",
  "phrygian",
  "harmonicMinor",
  "minorPentatonic",
] as const
export type ScaleId = (typeof SCALE_IDS)[number]

export const ARP_DIRECTIONS = ["up", "down", "upDown"] as const
export type ArpDirection = (typeof ARP_DIRECTIONS)[number]

export const ARP_RATES = [1, 2, 4] as const
export type ArpRate = (typeof ARP_RATES)[number]

export type BassStep = {
  midi: number
  gate: boolean
  accent: boolean
  slide: boolean
}

export type BassPattern = {
  shuffle: boolean
  steps: BassStep[]
}

export type BassTone = {
  wave: BassWave
  tune: number
  cutoff: number
  resonance: number
  envMod: number
  decay: number
  accent: number
}

export type KitPattern<V extends string> = {
  shuffle: boolean
  accents: boolean[]
  lanes: Record<V, Hit[]>
}

export type VoiceSetting = {
  level: number
  tune: number
  decay: number
  mute: boolean
}

export type Strip = {
  level: number
  pan: number
  delay: number
  on: boolean
}

export type DelayState = {
  steps: number
  feedback: number
}

export type DistortionState = {
  amount: number
  shape: number
  bassA: boolean
  bassB: boolean
  warm: boolean
  punch: boolean
}

export type CompressorState = {
  amount: number
  threshold: number
}

export type FilterState = {
  target: FilterTarget
  mode: FilterMode
  frequency: number
  resonance: number
  amount: number
  decay: number
  steps: Hit[]
}

export type Slot = {
  pattern: PatternId
  enabled: boolean
}

export type BassSlot = Slot & {
  tone: BassTone | null
}

export type SongBar = {
  bassA: BassSlot
  bassB: BassSlot
  warm: Slot
  punch: Slot
}

export type BassMachine = {
  patterns: Record<PatternId, BassPattern>
  tone: BassTone
  selected: PatternId
  enabled: boolean
}

export type KitMachine<V extends string> = {
  patterns: Record<PatternId, KitPattern<V>>
  voices: Record<V, VoiceSetting>
  selected: PatternId
  enabled: boolean
}

export type StudioState = {
  version: 2
  bpm: number
  shuffle: number
  mode: PlayMode
  loopStart: number
  loopBars: number
  songIndex: number
  bassA: BassMachine
  bassB: BassMachine
  warm: KitMachine<WarmVoice>
  punch: KitMachine<PunchVoice>
  mixer: {
    bassA: Strip
    bassB: Strip
    warm: Strip
    punch: Strip
    master: number
  }
  delay: DelayState
  distortion: DistortionState
  compressor: CompressorState
  filter: FilterState
  song: SongBar[]
  keyboardOctave: number
  lineOctave: number
  root: number
  scale: ScaleId
  chordDegree: number
  chordSize: 3 | 4
  spreadOctave: boolean
  direction: ArpDirection
  rate: ArpRate
  stack: StackState
  drone: DroneState
}

export type BassEvent =
  | { kind: "silent" }
  | { kind: "note"; midi: number; accent: boolean; glide: boolean }

export function assertNever(value: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(value)}`)
}
