export type GrowlTone = {
  sync: number
  cutoff: number
  resonance: number
  growl: number
  decay: number
  drive: number
  level: number
}

export type GrowlState = {
  enabled: boolean
  tone: GrowlTone
  steps: { midi: number; gate: boolean; accent: boolean; slide: boolean }[]
}

const TONE: GrowlTone = {
  sync: 64,
  cutoff: 30,
  resonance: 72,
  growl: 76,
  decay: 28,
  drive: 48,
  level: 54,
}

function unit(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(100, Math.max(0, Math.round(value)))
}

export function defaultGrowl(): GrowlState {
  return {
    enabled: false,
    tone: { ...TONE },
    steps: Array.from({ length: 16 }, () => ({ midi: 48, gate: false, accent: false, slide: false })),
  }
}

export function withGrowlTone(tone: GrowlTone, patch: Partial<GrowlTone>): GrowlTone {
  return {
    sync: patch.sync === undefined ? tone.sync : unit(patch.sync, tone.sync),
    cutoff: patch.cutoff === undefined ? tone.cutoff : unit(patch.cutoff, tone.cutoff),
    resonance: patch.resonance === undefined ? tone.resonance : unit(patch.resonance, tone.resonance),
    growl: patch.growl === undefined ? tone.growl : unit(patch.growl, tone.growl),
    decay: patch.decay === undefined ? tone.decay : unit(patch.decay, tone.decay),
    drive: patch.drive === undefined ? tone.drive : unit(patch.drive, tone.drive),
    level: patch.level === undefined ? tone.level : unit(patch.level, tone.level),
  }
}
