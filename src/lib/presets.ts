import {
  KIT_PIECES,
  PATTERNS,
  TRACK_PRESETS,
  type DrumTrack,
  type KitPiece,
  type SynthId,
  type SynthTrack,
  type Waveform,
} from "@/lib/studio"

export type DrumVoiceParams = {
  level: number
  tune: number
  decay: number
}

export type DrumPreset = Record<KitPiece, DrumVoiceParams>

export type SynthPreset = {
  waveform: Waveform
  tune: number
  cutoff: number
  resonance: number
  envMod: number
  decay: number
}

function kit(values: Record<KitPiece, DrumVoiceParams>): DrumPreset {
  return values
}

export const DRUM_PRESETS: Record<(typeof TRACK_PRESETS.drums)[number], DrumPreset> = {
  "Classic Kit": kit({
    Kick: { level: 78, tune: 0, decay: 42 },
    Snare: { level: 72, tune: 0, decay: 48 },
    Clap: { level: 68, tune: 0, decay: 46 },
    CH: { level: 62, tune: 0, decay: 28 },
    OH: { level: 60, tune: 0, decay: 52 },
    Rim: { level: 64, tune: 0, decay: 32 },
    Tom: { level: 70, tune: 0, decay: 50 },
    Crash: { level: 58, tune: 0, decay: 70 },
  }),
  "Industrial Kit": kit({
    Kick: { level: 82, tune: -5, decay: 48 },
    Snare: { level: 80, tune: 2, decay: 68 },
    Clap: { level: 78, tune: 1, decay: 62 },
    CH: { level: 66, tune: 3, decay: 30 },
    OH: { level: 64, tune: 2, decay: 58 },
    Rim: { level: 76, tune: 4, decay: 36 },
    Tom: { level: 74, tune: -4, decay: 55 },
    Crash: { level: 70, tune: 1, decay: 88 },
  }),
  "Minimal Kit": kit({
    Kick: { level: 74, tune: 0, decay: 22 },
    Snare: { level: 66, tune: 0, decay: 24 },
    Clap: { level: 48, tune: 0, decay: 20 },
    CH: { level: 58, tune: 1, decay: 14 },
    OH: { level: 50, tune: 0, decay: 22 },
    Rim: { level: 60, tune: 2, decay: 12 },
    Tom: { level: 62, tune: 0, decay: 26 },
    Crash: { level: 40, tune: 0, decay: 40 },
  }),
  "Sub Punch": kit({
    Kick: { level: 86, tune: -7, decay: 78 },
    Snare: { level: 70, tune: 0, decay: 40 },
    Clap: { level: 64, tune: 0, decay: 38 },
    CH: { level: 68, tune: 2, decay: 16 },
    OH: { level: 62, tune: 1, decay: 24 },
    Rim: { level: 60, tune: 0, decay: 18 },
    Tom: { level: 76, tune: -6, decay: 72 },
    Crash: { level: 52, tune: 0, decay: 60 },
  }),
}

export const SYNTH_PRESETS: {
  bass: Record<(typeof TRACK_PRESETS.bass)[number], SynthPreset>
  synth1: Record<(typeof TRACK_PRESETS.synth1)[number], SynthPreset>
  synth2: Record<(typeof TRACK_PRESETS.synth2)[number], SynthPreset>
} = {
  bass: {
    "Sub Acid": { waveform: "Saw", tune: 0, cutoff: 22, resonance: 72, envMod: 78, decay: 28 },
    "Deep Sub": { waveform: "Sine", tune: 0, cutoff: 18, resonance: 0, envMod: 12, decay: 62 },
    "Gritty Saw": { waveform: "Saw", tune: 0, cutoff: 58, resonance: 38, envMod: 42, decay: 22 },
    "Dark Acid": { waveform: "Square", tune: 0, cutoff: 24, resonance: 80, envMod: 70, decay: 16 },
  },
  synth1: {
    "Acid Lead": { waveform: "Saw", tune: 0, cutoff: 32, resonance: 68, envMod: 74, decay: 36 },
    "Sharp Stab": { waveform: "Square", tune: 0, cutoff: 78, resonance: 28, envMod: 55, decay: 12 },
    "Detuned Lead": { waveform: "Saw", tune: 0, cutoff: 62, resonance: 22, envMod: 30, decay: 58 },
    "Arp Pluck": { waveform: "Triangle", tune: 0, cutoff: 18, resonance: 40, envMod: 82, decay: 8 },
  },
  synth2: {
    "Dark Pad": { waveform: "Saw", tune: 0, cutoff: 26, resonance: 18, envMod: 22, decay: 78 },
    "Cold Strings": { waveform: "Triangle", tune: 0, cutoff: 58, resonance: 12, envMod: 18, decay: 84 },
    "Industrial Drone": { waveform: "Square", tune: -7, cutoff: 34, resonance: 55, envMod: 20, decay: 100 },
    "Glass Pad": { waveform: "Sine", tune: 0, cutoff: 72, resonance: 8, envMod: 16, decay: 80 },
  },
}

function drumPreset(name: string): DrumPreset {
  return DRUM_PRESETS[name as keyof typeof DRUM_PRESETS] ?? DRUM_PRESETS["Classic Kit"]
}

function synthPreset(id: SynthId, name: string): SynthPreset {
  switch (id) {
    case "bass":
      return SYNTH_PRESETS.bass[name as keyof typeof SYNTH_PRESETS.bass] ?? SYNTH_PRESETS.bass["Sub Acid"]
    case "synth1":
      return SYNTH_PRESETS.synth1[name as keyof typeof SYNTH_PRESETS.synth1] ?? SYNTH_PRESETS.synth1["Acid Lead"]
    case "synth2":
      return SYNTH_PRESETS.synth2[name as keyof typeof SYNTH_PRESETS.synth2] ?? SYNTH_PRESETS.synth2["Dark Pad"]
    default: {
      const exhaustive: never = id
      return exhaustive
    }
  }
}

export function applyDrumPreset(track: DrumTrack, preset: string): DrumTrack {
  const recipe = drumPreset(preset)
  const patterns = { ...track.patterns }
  for (const id of PATTERNS) {
    const voices = { ...patterns[id].voices }
    for (const piece of KIT_PIECES) {
      voices[piece] = { ...voices[piece], ...recipe[piece] }
    }
    patterns[id] = { voices }
  }
  return { ...track, preset, patterns }
}

export function applySynthPreset(id: SynthId, track: SynthTrack, preset: string): SynthTrack {
  return { ...track, preset, ...synthPreset(id, preset) }
}

export function resetDrumSound(track: DrumTrack): DrumTrack {
  return { ...applyDrumPreset(track, track.preset), swing: 0, volume: 70 }
}

export function resetSynthSound(id: SynthId, track: SynthTrack): SynthTrack {
  return { ...applySynthPreset(id, track, track.preset), swing: 0, volume: 70 }
}
