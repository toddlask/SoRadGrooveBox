import { assertNever, STEP_COUNT, type ArpDirection, type ScaleId } from "./types"

export const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const

export const SCALE_INTERVALS: Record<ScaleId, readonly number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  minorPentatonic: [0, 3, 5, 7, 10],
}

export const SCALE_LABELS: Record<ScaleId, string> = {
  minor: "Natural minor",
  major: "Major",
  dorian: "Dorian",
  phrygian: "Phrygian",
  harmonicMinor: "Harmonic minor",
  minorPentatonic: "Minor pentatonic",
}

export function noteName(pitchClass: number): string {
  const index = ((pitchClass % 12) + 12) % 12
  return NOTE_NAMES[index] ?? "C"
}

export function midiLabel(midi: number): string {
  const octave = Math.floor(midi / 12) - 1
  return `${noteName(midi)}${octave}`
}

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

/** Scientific pitch: C4 is MIDI 60, so octave 4 and pitch class 0. */
export function rootMidi(rootPc: number, octave: number): number {
  const pc = ((rootPc % 12) + 12) % 12
  return (octave + 1) * 12 + pc
}

export function scaleDegreeInterval(
  scale: readonly number[],
  degree: number,
  toneIndex: number,
): number {
  const span = scale.length
  const index = degree + toneIndex * 2
  const wrapped = ((index % span) + span) % span
  const octaves = Math.floor(index / span)
  return (scale[wrapped] ?? 0) + octaves * 12
}

export function chordIntervals(
  scale: readonly number[],
  degree: number,
  toneCount: number,
): number[] {
  return Array.from({ length: toneCount }, (_, tone) =>
    scaleDegreeInterval(scale, degree, tone),
  )
}

export type TriadQuality = "major" | "minor" | "diminished" | "augmented" | "other"

export function triadQuality(intervals: readonly number[]): TriadQuality {
  if (intervals.length < 3) return "other"
  const root = intervals[0] ?? 0
  const third = (intervals[1] ?? root) - root
  const fifth = (intervals[2] ?? root) - root
  if (third === 4 && fifth === 7) return "major"
  if (third === 3 && fifth === 7) return "minor"
  if (third === 3 && fifth === 6) return "diminished"
  if (third === 4 && fifth === 8) return "augmented"
  return "other"
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"] as const

export function romanForDegree(scale: readonly number[], degree: number): string {
  const numeral = ROMAN[degree % 7] ?? "I"
  const quality = triadQuality(chordIntervals(scale, degree, 3))
  switch (quality) {
    case "minor":
      return numeral.toLowerCase()
    case "diminished":
      return `${numeral.toLowerCase()}°`
    case "augmented":
      return `${numeral}+`
    case "major":
    case "other":
      return numeral
    default:
      return assertNever(quality)
  }
}

export function chordMidis(options: {
  rootPc: number
  octave: number
  scale: readonly number[]
  degree: number
  toneCount: number
  spreadOctave: boolean
}): number[] {
  const base = rootMidi(options.rootPc, options.octave)
  const notes = chordIntervals(options.scale, options.degree, options.toneCount).map(
    (interval) => base + interval,
  )
  const root = notes[0]
  if (options.spreadOctave && root !== undefined) notes.push(root + 12)
  return notes
}

export function chordToneCount(chordSize: 3 | 4, spreadOctave: boolean): number {
  return chordSize + (spreadOctave ? 1 : 0)
}

export function orderArpeggio(notes: readonly number[], direction: ArpDirection): number[] {
  const up = [...notes].sort((a, b) => a - b)
  switch (direction) {
    case "up":
      return up
    case "down":
      return [...up].reverse()
    case "upDown": {
      if (up.length <= 1) return up
      const down = [...up].reverse().slice(1, -1)
      return [...up, ...down]
    }
    default:
      return assertNever(direction)
  }
}

/** Chord-tone indexes, or null for a rest. Rate is measured in 16th notes. */
export function generateArpSteps(
  toneCount: number,
  direction: ArpDirection,
  rate: number,
  steps = STEP_COUNT,
): (number | null)[] {
  if (toneCount <= 0 || rate <= 0) return Array.from({ length: steps }, () => null)
  const order = orderArpeggio(
    Array.from({ length: toneCount }, (_, index) => index),
    direction,
  )
  let cursor = 0
  return Array.from({ length: steps }, (_, step) => {
    if (step % rate !== 0 || order.length === 0) return null
    const tone = order[cursor % order.length] ?? null
    cursor += 1
    return tone
  })
}

export function cycleArpStep(current: number | null, toneCount: number): number | null {
  if (toneCount <= 0) return null
  if (current === null || current < 0 || current >= toneCount) return 0
  const next = current + 1
  return next >= toneCount ? null : next
}

export function resolveArpMidis(
  steps: readonly (number | null)[],
  tones: readonly number[],
): (number | null)[] {
  if (tones.length === 0) return steps.map(() => null)
  return steps.map((step) => {
    if (step === null) return null
    const index = ((step % tones.length) + tones.length) % tones.length
    return tones[index] ?? null
  })
}
