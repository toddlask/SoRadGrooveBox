export type GuitarTone = {
  drive: number
  flange: number
  phase: number
  delay: number
  dive: number
  decay: number
  level: number
}

export type GuitarState = {
  enabled: boolean
  tone: GuitarTone
  steps: { midi: number; gate: boolean; accent: boolean; slide: boolean }[]
}

const TONE: GuitarTone = {
  drive: 58,
  flange: 64,
  phase: 42,
  delay: 28,
  dive: 36,
  decay: 34,
  level: 48,
}

function unit(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(100, Math.max(0, Math.round(value)))
}

export function defaultGuitar(): GuitarState {
  return {
    enabled: false,
    tone: { ...TONE },
    steps: Array.from({ length: 16 }, () => ({ midi: 64, gate: false, accent: false, slide: false })),
  }
}

export function withGuitarTone(tone: GuitarTone, patch: Partial<GuitarTone>): GuitarTone {
  return {
    drive: patch.drive === undefined ? tone.drive : unit(patch.drive, tone.drive),
    flange: patch.flange === undefined ? tone.flange : unit(patch.flange, tone.flange),
    phase: patch.phase === undefined ? tone.phase : unit(patch.phase, tone.phase),
    delay: patch.delay === undefined ? tone.delay : unit(patch.delay, tone.delay),
    dive: patch.dive === undefined ? tone.dive : unit(patch.dive, tone.dive),
    decay: patch.decay === undefined ? tone.decay : unit(patch.decay, tone.decay),
    level: patch.level === undefined ? tone.level : unit(patch.level, tone.level),
  }
}
