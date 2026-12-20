export type Theme = "dark" | "silver"
export type Waveform = "saw" | "square"
export type Bank = "A" | "B" | "C" | "D"
export type PcfMode = "bp" | "lp"
export type Transport = "stop" | "play" | "record"

export const BANKS: Bank[] = ["A", "B", "C", "D"]
export const BASS_KEYS = 13
export const STEPS = 16
export const KIT808_VOICES = [
  "AC",
  "BD",
  "SD",
  "LT",
  "MT",
  "HT",
  "RS",
  "CP",
  "CB",
  "CY",
  "OH",
  "CH",
] as const
export const KIT909_VOICES = [
  "BASS",
  "SNARE",
  "LO TOM",
  "MID TOM",
  "HI TOM",
  "RS",
  "CP",
  "CH",
  "OH",
  "CC",
  "RC",
] as const
export const SIDEBAR = [
  "SONG EDIT",
  "PATTN BANKS",
  "MODS",
  "SAVE",
  "AUDIO EXPORT",
  "SYNC",
  "MIDI EXPORT",
  "RESET",
  "MY SONGS",
] as const

export type Kit808Voice = (typeof KIT808_VOICES)[number]
export type SidebarAction = (typeof SIDEBAR)[number]

export interface PatternModule {
  selected: number
  bank: Bank
  swing: boolean
  length: number
  lit: boolean
}

export interface BassState {
  waveform: Waveform
  knobs: [number, number, number, number, number, number]
  editStep: number
  pitchMode: boolean
  keys: boolean[]
  octDown: boolean
  octUp: boolean
  accent: boolean
  slide: boolean
}

export interface Kit808State {
  top: number[]
  midKnobs: [number, number, number, number, number]
  switches: [boolean, boolean, boolean, boolean, boolean]
  voice: number
  steps: boolean[]
}

export interface Kit909State {
  ac: boolean
  flam: boolean
  top: number[]
  bottom: number[]
  steps: boolean[]
}

export interface MixState {
  enabled: boolean
  pan: number
  delay: number
  level: number
  dist: boolean
  pcf: boolean
  comp: boolean
}

export interface RackState {
  theme: Theme
  swing: number
  tempo: number
  songMode: boolean
  transport: Transport
  bar: number
  loop: boolean
  start: number
  length: number
  playhead: number
  patterns: [PatternModule, PatternModule, PatternModule, PatternModule]
  bass: [BassState, BassState]
  kit808: Kit808State
  kit909: Kit909State
  mix: [MixState, MixState, MixState, MixState]
  master: number
  masterComp: boolean
  meters: [number, number]
  pcfOn: boolean
  pcfPattern: number
  pcfMode: PcfMode
  pcf: [number, number, number, number]
  delayOn: boolean
  delaySteps: number
  delayMode: boolean
  delayPan: number
  delayFb: number
  distOn: boolean
  distAmt: number
  distShape: number
  compOn: boolean
  compRatio: number
  compThres: number
  sidebar: SidebarAction | null
  toast: string | null
}

function steps(on: number[]): boolean[] {
  return Array.from({ length: STEPS }, (_, i) => on.includes(i))
}

function keys(on: number[]): boolean[] {
  return Array.from({ length: BASS_KEYS }, (_, i) => on.includes(i))
}

function pattern(selected = 1): PatternModule {
  return { selected, bank: "A", swing: true, length: 16, lit: true }
}

function bass(editStep: number, lit: number[]): BassState {
  return {
    waveform: "saw",
    knobs: [0.5, 0.62, 0.48, 0.55, 0.4, 0.58],
    editStep,
    pitchMode: true,
    keys: keys(lit),
    octDown: false,
    octUp: false,
    accent: false,
    slide: false,
  }
}

function mix(): MixState {
  return {
    enabled: true,
    pan: 0.5,
    delay: 0.28,
    level: 0.72,
    dist: false,
    pcf: false,
    comp: false,
  }
}

export function createDefaultState(): RackState {
  return {
    theme: "dark",
    swing: 0.42,
    tempo: 140,
    songMode: false,
    transport: "stop",
    bar: 0,
    loop: true,
    start: 1,
    length: 16,
    playhead: 0,
    patterns: [pattern(), pattern(), pattern(), pattern()],
    bass: [bass(1, [0, 3, 7]), bass(3, [2, 5, 10])],
    kit808: {
      top: [0.7, 0.5, 0.45, 0.68, 0.6, 0.55, 0.5, 0.48, 0.52, 0.4],
      midKnobs: [0.5, 0.42, 0.38, 0.46, 0.5],
      switches: [false, false, false, true, false],
      voice: 1,
      steps: steps([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]),
    },
    kit909: {
      ac: false,
      flam: false,
      top: [0.72, 0.4, 0.55, 0.5, 0.48, 0.52, 0.46, 0.44],
      bottom: [0.5, 0.42, 0.48, 0.46, 0.44, 0.5, 0.52, 0.4],
      steps: steps([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]),
    },
    mix: [mix(), mix(), mix(), mix()],
    master: 0.78,
    masterComp: false,
    meters: [0.62, 0.58],
    pcfOn: true,
    pcfPattern: 0,
    pcfMode: "lp",
    pcf: [0.55, 0.4, 0.35, 0.3],
    delayOn: true,
    delaySteps: 3,
    delayMode: false,
    delayPan: 0.5,
    delayFb: 0.42,
    distOn: false,
    distAmt: 0.3,
    distShape: 0.5,
    compOn: true,
    compRatio: 0.45,
    compThres: 0.55,
    sidebar: null,
    toast: null,
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function wrap(value: number, min: number, max: number): number {
  if (value > max) return min
  if (value < min) return max
  return value
}
