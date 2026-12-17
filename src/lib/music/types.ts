export const STEP_COUNT = 16

export const DRUM_IDS = ["kick", "snare", "hat", "openHat", "perc"] as const
export type DrumId = (typeof DRUM_IDS)[number]

export const DRUM_LABELS: Record<DrumId, string> = {
  kick: "Kick",
  snare: "Snare",
  hat: "Closed hat",
  openHat: "Open hat",
  perc: "Percussion",
}

export const DRUM_SHORT: Record<DrumId, string> = {
  kick: "K",
  snare: "S",
  hat: "CH",
  openHat: "OH",
  perc: "P",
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

export const WAVEFORMS = ["sine", "square", "sawtooth", "triangle"] as const
export type Waveform = (typeof WAVEFORMS)[number]

export const ARP_DIRECTIONS = ["up", "down", "upDown"] as const
export type ArpDirection = (typeof ARP_DIRECTIONS)[number]

export const ARP_RATES = [1, 2, 4] as const
export type ArpRate = (typeof ARP_RATES)[number]

export type DrumPattern = Record<DrumId, boolean[]>
export type Mutes = Record<DrumId, boolean>

export type SynthParams = {
  waveform: Waveform
  cutoff: number
  resonance: number
  attack: number
  decay: number
  sustain: number
  release: number
}

export type GrooveState = {
  bpm: number
  swing: number
  drums: DrumPattern
  mutes: Mutes
  synth: SynthParams
  keyboardOctave: number
  root: number
  arpOctave: number
  scale: ScaleId
  chordDegree: number
  chordSize: 3 | 4
  spreadOctave: boolean
  direction: ArpDirection
  rate: ArpRate
  arpSteps: (number | null)[]
  arpEnabled: boolean
}

export function assertNever(value: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(value)}`)
}
