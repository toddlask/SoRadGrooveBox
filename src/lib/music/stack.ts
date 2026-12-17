import type { BassStep } from "@/lib/music/types"

export const OSC_WAVES = ["saw", "square", "triangle", "noise"] as const
export type OscWave = (typeof OSC_WAVES)[number]

export const STACK_FILTERS = ["lowpass", "highpass", "bandpass"] as const
export type StackFilter = (typeof STACK_FILTERS)[number]

export const STACK_CATEGORIES = ["Basses", "Brass", "Keys", "Leads", "Pads", "Strings"] as const
export type StackCategory = (typeof STACK_CATEGORIES)[number]

export type StackTone = {
  wave1: OscWave
  wave2: OscWave
  detune: number
  mix: number
  sync: number
  xmod: number
  pitchEnv: number
  pitchDecay: number
  cutoff: number
  resonance: number
  filterMode: StackFilter
  filterEnv: number
  filterDecay: number
  attack: number
  decay: number
  sustain: number
  release: number
  lfoRate: number
  lfoDepth: number
  voices: number
  drift: number
  level: number
}

export type StackPreset = {
  id: string
  category: StackCategory
  name: string
  tone: StackTone
}

export type StackState = {
  enabled: boolean
  preset: string
  tone: StackTone
  steps: BassStep[]
}

const BASE: StackTone = {
  wave1: "saw",
  wave2: "square",
  detune: 7,
  mix: 32,
  sync: 0,
  xmod: 0,
  pitchEnv: 0,
  pitchDecay: 28,
  cutoff: 42,
  resonance: 22,
  filterMode: "lowpass",
  filterEnv: 36,
  filterDecay: 34,
  attack: 8,
  decay: 36,
  sustain: 62,
  release: 28,
  lfoRate: 22,
  lfoDepth: 0,
  voices: 4,
  drift: 18,
  level: 68,
}

function tone(patch: Partial<StackTone>): StackTone {
  return { ...BASE, ...patch }
}

export const STACK_PRESETS: readonly StackPreset[] = [
  { id: "round-sub", category: "Basses", name: "Round sub", tone: tone({ wave1: "triangle", wave2: "saw", detune: 12, mix: 18, cutoff: 22, resonance: 12, voices: 2, drift: 6, attack: 2, decay: 28, sustain: 80 }) },
  { id: "bark", category: "Basses", name: "Bark", tone: tone({ wave1: "square", wave2: "saw", detune: -12, mix: 40, sync: 28, cutoff: 30, resonance: 48, filterEnv: 62, pitchEnv: 18, voices: 3, decay: 22, sustain: 40 }) },
  { id: "soft-horn", category: "Brass", name: "Soft horn", tone: tone({ wave1: "saw", wave2: "square", detune: 0.2, mix: 22, cutoff: 38, resonance: 18, attack: 28, decay: 30, sustain: 74, filterEnv: 48, voices: 3, drift: 8 }) },
  { id: "fanfare", category: "Brass", name: "Fanfare", tone: tone({ wave1: "saw", wave2: "saw", detune: 0.15, mix: 30, cutoff: 48, resonance: 28, attack: 12, filterEnv: 70, pitchEnv: 12, voices: 5, sustain: 70 }) },
  { id: "electric-piano", category: "Keys", name: "Electric piano", tone: tone({ wave1: "triangle", wave2: "square", detune: 12, mix: 16, cutoff: 52, resonance: 10, attack: 1, decay: 48, sustain: 22, release: 40, voices: 6, drift: 4, xmod: 8 }) },
  { id: "clav", category: "Keys", name: "Clav", tone: tone({ wave1: "square", wave2: "saw", detune: 0, mix: 12, cutoff: 46, resonance: 36, filterEnv: 55, attack: 1, decay: 24, sustain: 12, voices: 4 }) },
  { id: "sync-lead", category: "Leads", name: "Sync lead", tone: tone({ wave1: "saw", wave2: "saw", detune: 12, mix: 55, sync: 78, xmod: 22, cutoff: 50, resonance: 40, filterEnv: 58, pitchEnv: 24, voices: 1, drift: 0, sustain: 70 }) },
  { id: "glass", category: "Leads", name: "Glass", tone: tone({ wave1: "triangle", wave2: "square", detune: 7, mix: 40, cutoff: 64, resonance: 52, attack: 4, decay: 40, sustain: 30, lfoRate: 48, lfoDepth: 18, voices: 2 }) },
  { id: "slow-sweep", category: "Pads", name: "Slow sweep", tone: tone({ wave1: "saw", wave2: "triangle", detune: 5, mix: 48, cutoff: 28, resonance: 20, attack: 62, decay: 50, sustain: 80, release: 70, filterEnv: 44, lfoRate: 8, lfoDepth: 22, voices: 6, drift: 28 }) },
  { id: "wide-air", category: "Pads", name: "Wide air", tone: tone({ wave1: "triangle", wave2: "noise", detune: 12, mix: 22, cutoff: 58, resonance: 8, attack: 40, sustain: 76, release: 80, voices: 8, drift: 36, lfoDepth: 10 }) },
  { id: "ensemble", category: "Strings", name: "Ensemble", tone: tone({ wave1: "saw", wave2: "saw", detune: 7, mix: 45, cutoff: 44, resonance: 14, attack: 36, decay: 28, sustain: 82, release: 48, voices: 8, drift: 32, lfoRate: 14, lfoDepth: 12 }) },
  { id: "solo-bow", category: "Strings", name: "Solo bow", tone: tone({ wave1: "saw", wave2: "triangle", detune: 0.1, mix: 18, cutoff: 40, resonance: 24, attack: 22, sustain: 78, filterEnv: 30, voices: 2, drift: 10, xmod: 12 }) },
]

export function stackPreset(id: string): StackPreset {
  return STACK_PRESETS.find((preset) => preset.id === id) ?? STACK_PRESETS[0]
}

export function stepStackPreset(id: string, direction: 1 | -1): StackPreset {
  const index = Math.max(0, STACK_PRESETS.findIndex((preset) => preset.id === id))
  const next = (index + direction + STACK_PRESETS.length) % STACK_PRESETS.length
  return STACK_PRESETS[next] ?? STACK_PRESETS[0]
}

function sequence(): BassStep[] {
  const notes = [45, null, 48, null, 52, 48, 45, null, 43, null, 45, 48, 52, null, 48, 45]
  return notes.map((midi, index) => ({
    midi: midi ?? 36,
    gate: midi !== null,
    accent: index === 0 || index === 8,
    slide: index === 4,
  }))
}

export function defaultStack(): StackState {
  const first = STACK_PRESETS[0]
  return { enabled: false, preset: first.id, tone: { ...first.tone }, steps: sequence() }
}

export function withStackTone(tone: StackTone, patch: Partial<StackTone>): StackTone {
  const next = { ...tone, ...patch }
  next.detune = clamp(next.detune, -24, 24)
  next.pitchEnv = clamp(next.pitchEnv, -100, 100)
  next.voices = clamp(Math.round(next.voices), 1, 8)
  for (const key of ["mix", "sync", "xmod", "pitchDecay", "cutoff", "resonance", "filterEnv", "filterDecay", "attack", "decay", "sustain", "release", "lfoRate", "lfoDepth", "drift", "level"] as const) {
    next[key] = clamp(next[key], 0, 100)
  }
  if (!OSC_WAVES.includes(next.wave1)) next.wave1 = tone.wave1
  if (!OSC_WAVES.includes(next.wave2)) next.wave2 = tone.wave2
  if (!STACK_FILTERS.includes(next.filterMode)) next.filterMode = tone.filterMode
  return next
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export const USER_STACK_KEY = "sorad-groovebox.stack-presets"

export type UserStackPreset = { name: string; tone: StackTone }

export function addUserPreset(list: readonly UserStackPreset[], preset: UserStackPreset): UserStackPreset[] {
  const name = preset.name.trim().slice(0, 40)
  if (!name) return [...list]
  return [...list.filter((item) => item.name !== name), { name, tone: withStackTone(preset.tone, {}) }]
}

export function readUserPresets(raw: string | null): UserStackPreset[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object" || typeof (item as { name?: unknown }).name !== "string") return []
      const tone = (item as { tone?: Partial<StackTone> }).tone
      if (!tone) return []
      return [{ name: (item as { name: string }).name, tone: withStackTone(BASE, tone) }]
    })
  } catch {
    return []
  }
}
