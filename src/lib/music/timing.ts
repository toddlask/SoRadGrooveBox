import { STEP_COUNT } from "./types"

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 120
  return clamp(Math.round(bpm), 60, 180)
}

/** 0 is straight 16ths. 1 delays every offbeat to a 3:1 ratio inside the 8th-note pair. */
export function clampSwing(swing: number): number {
  if (!Number.isFinite(swing)) return 0
  return clamp(swing, 0, 1)
}

/** Seconds from one straight 16th note to the next. */
export function stepDurationSeconds(bpm: number): number {
  return 60 / clampBpm(bpm) / 4
}

export function barDuration(bpm: number, steps = STEP_COUNT): number {
  return stepDurationSeconds(bpm) * steps
}

/**
 * Fraction of each 8th-note pair occupied by the downbeat 16th.
 * Straight time is 0.5 / 0.5. Full swing is 0.75 / 0.25, and the pair still
 * lasts exactly two 16ths so the tempo does not drift.
 */
export function swingSplit(swing: number): { long: number; short: number } {
  const long = 0.5 + clampSwing(swing) * 0.25
  return { long, short: 1 - long }
}

/** Seconds until the following 16th. Even indexes are downbeats of a pair. */
export function stepInterval(bpm: number, swing: number, stepIndex: number): number {
  const pair = stepDurationSeconds(bpm) * 2
  const { long, short } = swingSplit(swing)
  return stepIndex % 2 === 0 ? pair * long : pair * short
}

/**
 * Extra delay applied to an offbeat 16th when a pattern shuffles.
 * Full shuffle lands the offbeat halfway toward the next downbeat, which is
 * the same 3:1 pair as `stepInterval` at swing 1, without moving the grid.
 */
export function shuffleDelaySeconds(bpm: number, shuffle: number, stepIndex: number): number {
  if (stepIndex % 2 === 0) return 0
  return stepDurationSeconds(bpm) * clampSwing(shuffle) * 0.5
}

export function stepStartTime(bpm: number, swing: number, stepIndex: number): number {
  let time = 0
  for (let step = 0; step < stepIndex; step += 1) {
    time += stepInterval(bpm, swing, step)
  }
  return time
}

const CUTOFF_MIN = 80
const CUTOFF_MAX = 8000

export function clampCutoff(hz: number): number {
  if (!Number.isFinite(hz)) return 1200
  return clamp(hz, CUTOFF_MIN, CUTOFF_MAX)
}

/** Map 0–100 onto a logarithmic cutoff so the middle of the slider sits near 800 Hz. */
export function sliderToCutoff(slider: number): number {
  const amount = clamp(slider, 0, 100) / 100
  const min = Math.log(CUTOFF_MIN)
  const max = Math.log(CUTOFF_MAX)
  return Math.round(Math.exp(min + amount * (max - min)))
}

export function cutoffToSlider(hz: number): number {
  const min = Math.log(CUTOFF_MIN)
  const max = Math.log(CUTOFF_MAX)
  const amount = (Math.log(clampCutoff(hz)) - min) / (max - min)
  return Math.round(amount * 100)
}
