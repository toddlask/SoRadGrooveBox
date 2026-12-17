import { SCALE_INTERVALS } from "./harmony"
import {
  ARP_RATES,
  DRUM_IDS,
  SCALE_IDS,
  STEP_COUNT,
  WAVEFORMS,
  type ArpDirection,
  type ArpRate,
  type DrumPattern,
  type GrooveState,
  type Mutes,
  type ScaleId,
  type SynthParams,
  type Waveform,
} from "./types"

export const STORAGE_KEY = "sorad-groovebox.v1"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isBoolRow(value: unknown): value is boolean[] {
  return (
    Array.isArray(value) &&
    value.length === STEP_COUNT &&
    value.every((cell) => typeof cell === "boolean")
  )
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function isScaleId(value: unknown): value is ScaleId {
  return typeof value === "string" && (SCALE_IDS as readonly string[]).includes(value)
}

function isWaveform(value: unknown): value is Waveform {
  return typeof value === "string" && (WAVEFORMS as readonly string[]).includes(value)
}

function isDirection(value: unknown): value is ArpDirection {
  return value === "up" || value === "down" || value === "upDown"
}

function isRate(value: unknown): value is ArpRate {
  return typeof value === "number" && (ARP_RATES as readonly number[]).includes(value)
}

function parseDrums(value: unknown): DrumPattern | null {
  if (!isRecord(value)) return null
  const drums = {} as DrumPattern
  for (const id of DRUM_IDS) {
    if (!isBoolRow(value[id])) return null
    drums[id] = value[id]
  }
  return drums
}

function parseMutes(value: unknown): Mutes | null {
  if (!isRecord(value)) return null
  const mutes = {} as Mutes
  for (const id of DRUM_IDS) {
    if (typeof value[id] !== "boolean") return null
    mutes[id] = value[id]
  }
  return mutes
}

function parseSynth(value: unknown): SynthParams | null {
  if (!isRecord(value)) return null
  if (!isWaveform(value.waveform)) return null
  if (
    !isFiniteNumber(value.cutoff) ||
    !isFiniteNumber(value.resonance) ||
    !isFiniteNumber(value.attack) ||
    !isFiniteNumber(value.decay) ||
    !isFiniteNumber(value.sustain) ||
    !isFiniteNumber(value.release)
  ) {
    return null
  }
  return {
    waveform: value.waveform,
    cutoff: value.cutoff,
    resonance: value.resonance,
    attack: value.attack,
    decay: value.decay,
    sustain: value.sustain,
    release: value.release,
  }
}

function parseSteps(value: unknown): (number | null)[] | null {
  if (!Array.isArray(value) || value.length !== STEP_COUNT) return null
  const steps: (number | null)[] = []
  for (const cell of value) {
    if (cell === null) {
      steps.push(null)
      continue
    }
    if (typeof cell !== "number" || !Number.isInteger(cell) || cell < 0) return null
    steps.push(cell)
  }
  return steps
}

export function parseGroove(value: unknown): GrooveState | null {
  if (!isRecord(value)) return null
  const drums = parseDrums(value.drums)
  const mutes = parseMutes(value.mutes)
  const synth = parseSynth(value.synth)
  const arpSteps = parseSteps(value.arpSteps)
  if (!drums || !mutes || !synth || !arpSteps) return null
  if (!isFiniteNumber(value.bpm) || !isFiniteNumber(value.swing)) return null
  if (!isFiniteNumber(value.keyboardOctave) || !Number.isInteger(value.keyboardOctave)) return null
  if (!isFiniteNumber(value.arpOctave) || !Number.isInteger(value.arpOctave)) return null
  if (!isFiniteNumber(value.root) || !Number.isInteger(value.root)) return null
  if (!isScaleId(value.scale)) return null
  if (!isFiniteNumber(value.chordDegree) || !Number.isInteger(value.chordDegree)) return null
  if (value.chordDegree < 0 || value.chordDegree >= SCALE_INTERVALS[value.scale].length) return null
  if (value.chordSize !== 3 && value.chordSize !== 4) return null
  if (typeof value.spreadOctave !== "boolean" || typeof value.arpEnabled !== "boolean") return null
  if (!isDirection(value.direction) || !isRate(value.rate)) return null

  return {
    bpm: value.bpm,
    swing: value.swing,
    drums,
    mutes,
    synth,
    keyboardOctave: value.keyboardOctave,
    root: value.root,
    arpOctave: value.arpOctave,
    scale: value.scale,
    chordDegree: value.chordDegree,
    chordSize: value.chordSize,
    spreadOctave: value.spreadOctave,
    direction: value.direction,
    rate: value.rate,
    arpSteps,
    arpEnabled: value.arpEnabled,
  }
}

export function saveGroove(state: GrooveState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function loadGroove(): GrooveState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return parseGroove(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}
