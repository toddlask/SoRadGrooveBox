import {
  chordToneCount,
  generateArpSteps,
  SCALE_INTERVALS,
  cycleArpStep,
} from "./harmony"
import { clamp, clampBpm, clampCutoff, clampSwing } from "./timing"
import {
  DRUM_IDS,
  STEP_COUNT,
  assertNever,
  type ArpDirection,
  type ArpRate,
  type DrumId,
  type DrumPattern,
  type GrooveState,
  type Mutes,
  type ScaleId,
  type SynthParams,
  type Waveform,
} from "./types"

export type GrooveAction =
  | { type: "bpm"; bpm: number }
  | { type: "swing"; swing: number }
  | { type: "toggle-step"; drum: DrumId; step: number }
  | { type: "mute"; drum: DrumId }
  | { type: "waveform"; waveform: Waveform }
  | { type: "cutoff"; cutoff: number }
  | { type: "resonance"; resonance: number }
  | { type: "attack"; attack: number }
  | { type: "decay"; decay: number }
  | { type: "sustain"; sustain: number }
  | { type: "release"; release: number }
  | { type: "keyboard-octave"; octave: number }
  | { type: "arp-octave"; octave: number }
  | { type: "root"; root: number }
  | { type: "scale"; scale: ScaleId }
  | { type: "degree"; degree: number }
  | { type: "chord-size"; size: 3 | 4 }
  | { type: "spread"; spread: boolean }
  | { type: "direction"; direction: ArpDirection }
  | { type: "rate"; rate: ArpRate }
  | { type: "cycle-arp"; step: number }
  | { type: "regenerate" }
  | { type: "arp-enabled"; enabled: boolean }
  | { type: "replace"; state: GrooveState }

export function emptyDrums(): DrumPattern {
  return {
    kick: Array.from({ length: STEP_COUNT }, () => false),
    snare: Array.from({ length: STEP_COUNT }, () => false),
    hat: Array.from({ length: STEP_COUNT }, () => false),
    openHat: Array.from({ length: STEP_COUNT }, () => false),
    perc: Array.from({ length: STEP_COUNT }, () => false),
  }
}

export function drumRow(pattern: string): boolean[] {
  return pattern
    .padEnd(STEP_COUNT, ".")
    .slice(0, STEP_COUNT)
    .split("")
    .map((cell) => cell === "x")
}

export function silentMutes(): Mutes {
  return { kick: false, snare: false, hat: false, openHat: false, perc: false }
}

/** Closed hat is choked when an open hat lands on the same step. */
export function hitsAt(drums: DrumPattern, mutes: Mutes, step: number): DrumId[] {
  const hits: DrumId[] = []
  for (const id of DRUM_IDS) {
    if (drums[id][step] && !mutes[id]) hits.push(id)
  }
  if (hits.includes("openHat") && hits.includes("hat")) {
    return hits.filter((id) => id !== "hat")
  }
  return hits
}

function rewrite(state: GrooveState): (number | null)[] {
  return generateArpSteps(
    chordToneCount(state.chordSize, state.spreadOctave),
    state.direction,
    state.rate,
  )
}

function withArp(state: GrooveState): GrooveState {
  return { ...state, arpSteps: rewrite(state) }
}

function clampDegree(scale: ScaleId, degree: number): number {
  const last = SCALE_INTERVALS[scale].length - 1
  if (!Number.isInteger(degree)) return 0
  return Math.min(Math.max(degree, 0), last)
}

function clampOctave(octave: number, fallback: number): number {
  if (!Number.isInteger(octave)) return fallback
  return Math.min(6, Math.max(1, octave))
}

export function grooveReducer(state: GrooveState, action: GrooveAction): GrooveState {
  switch (action.type) {
    case "bpm":
      return { ...state, bpm: clampBpm(action.bpm) }
    case "swing":
      return { ...state, swing: clampSwing(action.swing) }
    case "toggle-step": {
      if (action.step < 0 || action.step >= STEP_COUNT) return state
      const row = state.drums[action.drum].slice()
      row[action.step] = !row[action.step]
      return { ...state, drums: { ...state.drums, [action.drum]: row } }
    }
    case "mute":
      return {
        ...state,
        mutes: { ...state.mutes, [action.drum]: !state.mutes[action.drum] },
      }
    case "waveform":
      return { ...state, synth: { ...state.synth, waveform: action.waveform } }
    case "cutoff":
      return { ...state, synth: { ...state.synth, cutoff: clampCutoff(action.cutoff) } }
    case "resonance":
      return {
        ...state,
        synth: { ...state.synth, resonance: clamp(action.resonance, 0.2, 14) },
      }
    case "attack":
      return { ...state, synth: { ...state.synth, attack: clamp(action.attack, 0.005, 1.2) } }
    case "decay":
      return { ...state, synth: { ...state.synth, decay: clamp(action.decay, 0.02, 1.5) } }
    case "sustain":
      return { ...state, synth: { ...state.synth, sustain: clamp(action.sustain, 0, 1) } }
    case "release":
      return { ...state, synth: { ...state.synth, release: clamp(action.release, 0.02, 2) } }
    case "keyboard-octave":
      return { ...state, keyboardOctave: clampOctave(action.octave, state.keyboardOctave) }
    case "arp-octave":
      return { ...state, arpOctave: clampOctave(action.octave, state.arpOctave) }
    case "root":
      return { ...state, root: ((action.root % 12) + 12) % 12 }
    case "scale":
      return { ...state, scale: action.scale, chordDegree: clampDegree(action.scale, state.chordDegree) }
    case "degree":
      return { ...state, chordDegree: clampDegree(state.scale, action.degree) }
    case "chord-size":
      return withArp({ ...state, chordSize: action.size })
    case "spread":
      return withArp({ ...state, spreadOctave: action.spread })
    case "direction":
      return withArp({ ...state, direction: action.direction })
    case "rate":
      return withArp({ ...state, rate: action.rate })
    case "cycle-arp": {
      if (action.step < 0 || action.step >= STEP_COUNT) return state
      const steps = state.arpSteps.slice()
      steps[action.step] = cycleArpStep(
        steps[action.step] ?? null,
        chordToneCount(state.chordSize, state.spreadOctave),
      )
      return { ...state, arpSteps: steps }
    }
    case "regenerate":
      return withArp(state)
    case "arp-enabled":
      return { ...state, arpEnabled: action.enabled }
    case "replace":
      return action.state
    default:
      return assertNever(action)
  }
}

const technoSynth: SynthParams = {
  waveform: "sawtooth",
  cutoff: 740,
  resonance: 0.7,
  attack: 0.005,
  decay: 0.14,
  sustain: 0.15,
  release: 0.08,
}

const tranceSynth: SynthParams = {
  waveform: "sawtooth",
  cutoff: 2400,
  resonance: 7,
  attack: 0.03,
  decay: 0.28,
  sustain: 0.55,
  release: 0.42,
}

function baseState(partial: Omit<GrooveState, "arpSteps">): GrooveState {
  return withArp({ ...partial, arpSteps: Array.from({ length: STEP_COUNT }, () => null) })
}

/** Four-on-the-floor with offbeat hats and a short minor bass arp. */
export function createTechno(): GrooveState {
  return baseState({
    bpm: 132,
    swing: 0,
    drums: {
      kick: drumRow("x...x...x...x..."),
      snare: drumRow("....x.......x..."),
      hat: drumRow("..x...x...x...x."),
      openHat: drumRow("..............x."),
      perc: drumRow("...x.......x...."),
    },
    mutes: silentMutes(),
    synth: technoSynth,
    keyboardOctave: 4,
    root: 9,
    arpOctave: 2,
    scale: "minor",
    chordDegree: 0,
    chordSize: 3,
    spreadOctave: false,
    direction: "up",
    rate: 2,
    arpEnabled: true,
  })
}

/** Driving hats and a 16th-note minor arp with the root repeated an octave up. */
export function createTrance(): GrooveState {
  return baseState({
    bpm: 138,
    swing: 0,
    drums: {
      kick: drumRow("x...x...x...x..."),
      snare: drumRow("....x.......x..."),
      hat: drumRow("x.x.x.x.x.x.x.x."),
      openHat: drumRow("......x.......x."),
      perc: drumRow("..x.......x....."),
    },
    mutes: silentMutes(),
    synth: tranceSynth,
    keyboardOctave: 4,
    root: 9,
    arpOctave: 4,
    scale: "minor",
    chordDegree: 0,
    chordSize: 3,
    spreadOctave: true,
    direction: "up",
    rate: 1,
    arpEnabled: true,
  })
}

