import {
  GLOBAL_PRESETS,
  KIT_PIECES,
  PATTERNS,
  STEPS,
  TRACK_PRESETS,
  type DrumPattern,
  type DrumTrack,
  type KitPiece,
  type Note,
  type StudioState,
  type SynthId,
  type SynthPattern,
  type SynthTrack,
  type Waveform,
  createStudio as createEmptyStudio,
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
  "Warehouse Kit": kit({
    Kick: { level: 84, tune: -2, decay: 36 },
    Snare: { level: 74, tune: 1, decay: 34 },
    Clap: { level: 70, tune: 0, decay: 30 },
    CH: { level: 64, tune: 2, decay: 18 },
    OH: { level: 58, tune: 1, decay: 28 },
    Rim: { level: 62, tune: 3, decay: 16 },
    Tom: { level: 68, tune: -3, decay: 40 },
    Crash: { level: 50, tune: 0, decay: 54 },
  }),
  "Trance Drive": kit({
    Kick: { level: 80, tune: 1, decay: 32 },
    Snare: { level: 70, tune: 2, decay: 28 },
    Clap: { level: 76, tune: 1, decay: 26 },
    CH: { level: 70, tune: 4, decay: 12 },
    OH: { level: 66, tune: 3, decay: 34 },
    Rim: { level: 58, tune: 2, decay: 14 },
    Tom: { level: 64, tune: 0, decay: 30 },
    Crash: { level: 62, tune: 2, decay: 76 },
  }),
  "Foundry Kit": kit({
    Kick: { level: 88, tune: -6, decay: 40 },
    Snare: { level: 82, tune: 5, decay: 52 },
    Clap: { level: 80, tune: 3, decay: 44 },
    CH: { level: 60, tune: 6, decay: 20 },
    OH: { level: 56, tune: 4, decay: 36 },
    Rim: { level: 78, tune: 7, decay: 18 },
    Tom: { level: 72, tune: -5, decay: 46 },
    Crash: { level: 74, tune: 3, decay: 92 },
  }),
  "Stomp Kit": kit({
    Kick: { level: 90, tune: -4, decay: 28 },
    Snare: { level: 84, tune: 0, decay: 22 },
    Clap: { level: 72, tune: -1, decay: 20 },
    CH: { level: 54, tune: 0, decay: 16 },
    OH: { level: 48, tune: 0, decay: 20 },
    Rim: { level: 70, tune: 1, decay: 14 },
    Tom: { level: 66, tune: -2, decay: 24 },
    Crash: { level: 44, tune: 0, decay: 36 },
  }),
  "Acid Machine": kit({
    Kick: { level: 76, tune: 0, decay: 30 },
    Snare: { level: 68, tune: 3, decay: 26 },
    Clap: { level: 74, tune: 2, decay: 24 },
    CH: { level: 72, tune: 5, decay: 10 },
    OH: { level: 64, tune: 4, decay: 22 },
    Rim: { level: 66, tune: 4, decay: 12 },
    Tom: { level: 60, tune: 1, decay: 28 },
    Crash: { level: 48, tune: 2, decay: 48 },
  }),
  "Dub Chamber": kit({
    Kick: { level: 80, tune: -3, decay: 64 },
    Snare: { level: 62, tune: -1, decay: 58 },
    Clap: { level: 54, tune: 0, decay: 50 },
    CH: { level: 50, tune: -2, decay: 24 },
    OH: { level: 56, tune: -1, decay: 70 },
    Rim: { level: 58, tune: 0, decay: 28 },
    Tom: { level: 68, tune: -4, decay: 66 },
    Crash: { level: 46, tune: -2, decay: 80 },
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
    "Warehouse Roll": { waveform: "Saw", tune: 0, cutoff: 30, resonance: 46, envMod: 52, decay: 20 },
    "Trance Pulse": { waveform: "Saw", tune: 0, cutoff: 36, resonance: 28, envMod: 40, decay: 18 },
    "Foundry Grind": { waveform: "Square", tune: -2, cutoff: 42, resonance: 58, envMod: 64, decay: 24 },
    "EBM Octave": { waveform: "Square", tune: -12, cutoff: 34, resonance: 22, envMod: 30, decay: 26 },
    "Neon Acid": { waveform: "Saw", tune: 0, cutoff: 16, resonance: 88, envMod: 90, decay: 14 },
    "Dub Pressure": { waveform: "Sine", tune: -5, cutoff: 20, resonance: 8, envMod: 18, decay: 70 },
  },
  synth1: {
    "Acid Lead": { waveform: "Saw", tune: 0, cutoff: 32, resonance: 68, envMod: 74, decay: 36 },
    "Sharp Stab": { waveform: "Square", tune: 0, cutoff: 78, resonance: 28, envMod: 55, decay: 12 },
    "Detuned Lead": { waveform: "Saw", tune: 0, cutoff: 62, resonance: 22, envMod: 30, decay: 58 },
    "Arp Pluck": { waveform: "Triangle", tune: 0, cutoff: 18, resonance: 40, envMod: 82, decay: 8 },
    "Trance Beam": { waveform: "Saw", tune: 0, cutoff: 54, resonance: 34, envMod: 48, decay: 62 },
    "EBM Spike": { waveform: "Square", tune: 0, cutoff: 70, resonance: 18, envMod: 36, decay: 10 },
    "Acid Needle": { waveform: "Saw", tune: 0, cutoff: 20, resonance: 84, envMod: 88, decay: 18 },
    "Electro Blip": { waveform: "Triangle", tune: 5, cutoff: 46, resonance: 26, envMod: 60, decay: 9 },
    "Dub Phrase": { waveform: "Sine", tune: -2, cutoff: 38, resonance: 14, envMod: 24, decay: 54 },
    "Industrial Razor": { waveform: "Square", tune: 2, cutoff: 64, resonance: 50, envMod: 72, decay: 16 },
  },
  synth2: {
    "Dark Pad": { waveform: "Saw", tune: 0, cutoff: 26, resonance: 18, envMod: 22, decay: 78 },
    "Cold Strings": { waveform: "Triangle", tune: 0, cutoff: 58, resonance: 12, envMod: 18, decay: 84 },
    "Industrial Drone": { waveform: "Square", tune: -7, cutoff: 34, resonance: 55, envMod: 20, decay: 100 },
    "Glass Pad": { waveform: "Sine", tune: 0, cutoff: 72, resonance: 8, envMod: 16, decay: 80 },
    "Trance Wash": { waveform: "Saw", tune: 0, cutoff: 48, resonance: 20, envMod: 28, decay: 88 },
    "EBM Night": { waveform: "Square", tune: -5, cutoff: 30, resonance: 36, envMod: 18, decay: 72 },
    "Acid Haze": { waveform: "Saw", tune: 0, cutoff: 22, resonance: 62, envMod: 54, decay: 66 },
    "Electro Shimmer": { waveform: "Triangle", tune: 3, cutoff: 68, resonance: 16, envMod: 22, decay: 58 },
    "Dub Fog": { waveform: "Sine", tune: -3, cutoff: 28, resonance: 10, envMod: 14, decay: 92 },
    "Foundry Ash": { waveform: "Square", tune: -8, cutoff: 36, resonance: 44, envMod: 26, decay: 96 },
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
  return { ...applyDrumPreset(track, track.preset), swing: 0, volume: 84 }
}

export function resetSynthSound(id: SynthId, track: SynthTrack): SynthTrack {
  return {
    ...applySynthPreset(id, track, track.preset),
    swing: 0,
    volume: id === "bass" ? 76 : id === "synth1" ? 68 : 56,
  }
}

type DrumHits = Partial<Record<KitPiece, { steps: number[]; accents?: number[] }>>

function flags(hits: number[] = []): boolean[] {
  return Array.from({ length: STEPS }, (_, i) => hits.includes(i))
}

function tieFlags(hits: number[] = []): boolean[] {
  return Array.from({ length: STEPS - 1 }, (_, i) => hits.includes(i))
}

function noteLine(map: Partial<Record<number, Note>>, fill: Note = "C"): Note[] {
  return Array.from({ length: STEPS }, (_, i) => map[i] ?? fill)
}

function emptyDrumPattern(preset: string): DrumPattern {
  const recipe = drumPreset(preset)
  const voices = {} as DrumPattern["voices"]
  for (const piece of KIT_PIECES) {
    voices[piece] = { steps: flags(), accents: flags(), ...recipe[piece] }
  }
  return { voices }
}

function drumPatternFrom(preset: string, hits: DrumHits): DrumPattern {
  const pattern = emptyDrumPattern(preset)
  for (const piece of KIT_PIECES) {
    const hit = hits[piece]
    if (!hit) continue
    pattern.voices[piece] = {
      ...pattern.voices[piece],
      steps: flags(hit.steps),
      accents: flags(hit.accents),
    }
  }
  return pattern
}

function emptySynthPattern(): SynthPattern {
  return { steps: flags(), notes: noteLine({}), ties: tieFlags() }
}

function synthPatternFrom(steps: number[], notes: Partial<Record<number, Note>>, ties: number[] = []): SynthPattern {
  return { steps: flags(steps), notes: noteLine(notes), ties: tieFlags(ties) }
}

function drumTrack(preset: string, swing: number, volume: number, a1: DrumPattern): DrumTrack {
  return {
    preset,
    pattern: "A1",
    swing,
    mute: false,
    solo: false,
    volume,
    kit: "Kick",
    patterns: { A1: a1, A2: emptyDrumPattern(preset), A3: emptyDrumPattern(preset), A4: emptyDrumPattern(preset) },
  }
}

function synthTrack(id: SynthId, preset: string, swing: number, volume: number, a1: SynthPattern): SynthTrack {
  return {
    preset,
    pattern: "A1",
    swing,
    mute: false,
    solo: false,
    volume,
    ...synthPreset(id, preset),
    patterns: { A1: a1, A2: emptySynthPattern(), A3: emptySynthPattern(), A4: emptySynthPattern() },
  }
}

type GlobalRecipe = {
  bpm: number
  drums: DrumTrack
  bass: SynthTrack
  synth1: SynthTrack
  synth2: SynthTrack
}

const GLOBAL_RECIPES: Record<(typeof GLOBAL_PRESETS)[number], GlobalRecipe> = {
  "INIT 00": {
    bpm: 130,
    drums: drumTrack("Classic Kit", 0, 84, emptyDrumPattern("Classic Kit")),
    bass: synthTrack("bass", "Sub Acid", 0, 76, emptySynthPattern()),
    synth1: synthTrack("synth1", "Acid Lead", 0, 68, emptySynthPattern()),
    synth2: synthTrack("synth2", "Dark Pad", 0, 56, emptySynthPattern()),
  },
  "Industrial Acid 01": {
    bpm: 132,
    drums: drumTrack("Industrial Kit", 18, 74, drumPatternFrom("Industrial Kit", {
      Kick: { steps: [0, 4, 8, 12], accents: [0, 8] },
      Snare: { steps: [4, 12], accents: [4, 12] },
      Clap: { steps: [4, 12] },
      CH: { steps: [0, 2, 4, 6, 8, 10, 12, 14], accents: [0, 8] },
      OH: { steps: [6, 14] },
      Crash: { steps: [0], accents: [0] },
    })),
    bass: synthTrack("bass", "Sub Acid", 18, 72, synthPatternFrom(
      [0, 2, 3, 6, 7, 8, 10, 11, 14],
      { 0: "C", 2: "C", 3: "D#", 6: "C", 7: "F", 8: "C", 10: "G", 11: "C", 14: "A#" },
      [2, 6, 10],
    )),
    synth1: synthTrack("synth1", "Acid Lead", 18, 68, synthPatternFrom(
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      { 0: "C", 1: "D#", 2: "F", 3: "G", 4: "A#", 5: "G", 6: "F", 7: "D#", 8: "C", 9: "D#", 10: "G", 11: "A#", 12: "G", 13: "F", 14: "D#", 15: "C" },
      [3, 7, 11],
    )),
    synth2: synthTrack("synth2", "Industrial Drone", 8, 62, synthPatternFrom(
      [0, 8],
      { 0: "C", 8: "G" },
      [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14],
    )),
  },
  "Dark Techno 02": {
    bpm: 128,
    drums: drumTrack("Sub Punch", 0, 76, drumPatternFrom("Sub Punch", {
      Kick: { steps: [0, 4, 8, 12], accents: [0, 4, 8, 12] },
      OH: { steps: [2, 6, 10, 14] },
      CH: { steps: [0, 4, 8, 12] },
      Tom: { steps: [7, 15], accents: [15] },
      Rim: { steps: [11] },
    })),
    bass: synthTrack("bass", "Dark Acid", 0, 74, synthPatternFrom(
      [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15],
      { 0: "C", 2: "C", 3: "C", 4: "D#", 6: "C", 7: "G", 8: "C", 10: "C", 11: "A#", 12: "C", 14: "G", 15: "D#" },
      [2, 6, 10, 14],
    )),
    synth1: synthTrack("synth1", "Sharp Stab", 0, 66, synthPatternFrom(
      [3, 6, 11, 14],
      { 3: "G", 6: "A#", 11: "D#", 14: "G" },
    )),
    synth2: synthTrack("synth2", "Cold Strings", 0, 60, synthPatternFrom(
      [0, 8],
      { 0: "C", 8: "D#" },
      [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14],
    )),
  },
  "Minimal Pulse 03": {
    bpm: 124,
    drums: drumTrack("Minimal Kit", 12, 70, drumPatternFrom("Minimal Kit", {
      Kick: { steps: [0, 8, 10], accents: [0] },
      Rim: { steps: [4, 7, 12, 15], accents: [4, 12] },
      CH: { steps: [2, 6, 14] },
      OH: { steps: [11] },
    })),
    bass: synthTrack("bass", "Deep Sub", 12, 72, synthPatternFrom(
      [0, 6, 8, 14],
      { 0: "C", 6: "C", 8: "A#", 14: "G" },
      [0, 8],
    )),
    synth1: synthTrack("synth1", "Arp Pluck", 12, 64, synthPatternFrom(
      [1, 4, 6, 9, 12, 14],
      { 1: "G", 4: "A#", 6: "D#", 9: "G", 12: "C", 14: "F" },
    )),
    synth2: synthTrack("synth2", "Glass Pad", 6, 58, synthPatternFrom(
      [0, 8],
      { 0: "D#", 8: "G" },
      [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14],
    )),
  },
  "Neon Trance 04": {
    bpm: 138,
    drums: drumTrack("Classic Kit", 0, 74, drumPatternFrom("Classic Kit", {
      Kick: { steps: [0, 4, 8, 12], accents: [0, 8] },
      CH: { steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], accents: [0, 4, 8, 12] },
      OH: { steps: [2, 6, 10, 14] },
      Clap: { steps: [4, 12] },
    })),
    bass: synthTrack("bass", "Gritty Saw", 0, 72, synthPatternFrom(
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      { 0: "C", 1: "C", 2: "C", 3: "D#", 4: "C", 5: "C", 6: "G", 7: "C", 8: "C", 9: "C", 10: "A#", 11: "C", 12: "C", 13: "G", 14: "F", 15: "D#" },
      [0, 4, 8, 12],
    )),
    synth1: synthTrack("synth1", "Detuned Lead", 0, 66, synthPatternFrom(
      [0, 3, 6, 8, 11, 14],
      { 0: "C", 3: "G", 6: "A#", 8: "G", 11: "F", 14: "D#" },
      [0, 8],
    )),
    synth2: synthTrack("synth2", "Glass Pad", 0, 58, synthPatternFrom(
      [0, 8],
      { 0: "C", 8: "G" },
      [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14],
    )),
  },
  "EBM Stomp 05": {
    bpm: 118,
    drums: drumTrack("Industrial Kit", 0, 78, drumPatternFrom("Industrial Kit", {
      Kick: { steps: [0, 3, 8, 11], accents: [0, 8] },
      Snare: { steps: [4, 12], accents: [4, 12] },
      Clap: { steps: [4, 12] },
      Rim: { steps: [6, 14] },
      CH: { steps: [2, 6, 10, 14] },
    })),
    bass: synthTrack("bass", "Gritty Saw", 0, 76, synthPatternFrom(
      [0, 2, 4, 6, 8, 10, 12, 14],
      { 0: "C", 2: "C", 4: "C", 6: "G", 8: "C", 10: "C", 12: "A#", 14: "G" },
    )),
    synth1: synthTrack("synth1", "Sharp Stab", 0, 68, synthPatternFrom(
      [2, 6, 10, 14],
      { 2: "D#", 6: "G", 10: "A#", 14: "C" },
    )),
    synth2: synthTrack("synth2", "Industrial Drone", 0, 60, synthPatternFrom(
      [0],
      { 0: "C" },
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    )),
  },
  "Acid Trance 06": {
    bpm: 140,
    drums: drumTrack("Sub Punch", 0, 76, drumPatternFrom("Sub Punch", {
      Kick: { steps: [0, 4, 8, 12], accents: [0, 4, 8, 12] },
      CH: { steps: [2, 6, 10, 14] },
      OH: { steps: [6, 14] },
      Clap: { steps: [4, 12], accents: [12] },
      Crash: { steps: [0] },
    })),
    bass: synthTrack("bass", "Sub Acid", 0, 74, synthPatternFrom(
      [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15],
      { 0: "C", 2: "C", 3: "D#", 4: "C", 6: "F", 7: "C", 8: "C", 10: "G", 11: "C", 12: "C", 14: "A#", 15: "G" },
      [2, 6, 10, 14],
    )),
    synth1: synthTrack("synth1", "Acid Lead", 0, 68, synthPatternFrom(
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15],
      { 0: "C", 1: "D#", 2: "G", 3: "A#", 5: "G", 6: "F", 7: "D#", 8: "C", 9: "F", 10: "G", 11: "A#", 13: "G", 14: "D#", 15: "C" },
      [3, 11],
    )),
    synth2: synthTrack("synth2", "Cold Strings", 0, 58, synthPatternFrom(
      [0, 8],
      { 0: "C", 8: "D#" },
      [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14],
    )),
  },
  "Electro Machine 07": {
    bpm: 126,
    drums: drumTrack("Minimal Kit", 8, 72, drumPatternFrom("Minimal Kit", {
      Kick: { steps: [0, 6, 8, 14], accents: [0, 8] },
      Snare: { steps: [4, 12], accents: [4] },
      Clap: { steps: [12] },
      CH: { steps: [2, 3, 7, 10, 11, 15] },
      Rim: { steps: [5, 13] },
    })),
    bass: synthTrack("bass", "Deep Sub", 8, 74, synthPatternFrom(
      [0, 3, 6, 8, 11, 14],
      { 0: "C", 3: "C", 6: "A#", 8: "C", 11: "G", 14: "D#" },
      [0, 8],
    )),
    synth1: synthTrack("synth1", "Arp Pluck", 8, 66, synthPatternFrom(
      [1, 2, 5, 7, 9, 10, 13, 15],
      { 1: "C", 2: "D#", 5: "G", 7: "A#", 9: "G", 10: "F", 13: "D#", 15: "C" },
    )),
    synth2: synthTrack("synth2", "Glass Pad", 4, 56, synthPatternFrom(
      [0, 8],
      { 0: "G", 8: "A#" },
      [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14],
    )),
  },
  "Cyber Industrial 08": {
    bpm: 136,
    drums: drumTrack("Industrial Kit", 6, 78, drumPatternFrom("Industrial Kit", {
      Kick: { steps: [0, 4, 7, 8, 12], accents: [0, 8] },
      Snare: { steps: [4, 12], accents: [4, 12] },
      Rim: { steps: [2, 10, 15] },
      CH: { steps: [0, 2, 4, 6, 8, 10, 12, 14] },
      Crash: { steps: [0], accents: [0] },
      Tom: { steps: [14] },
    })),
    bass: synthTrack("bass", "Dark Acid", 6, 74, synthPatternFrom(
      [0, 2, 3, 5, 6, 8, 10, 11, 13, 14],
      { 0: "C", 2: "C", 3: "D#", 5: "C", 6: "G", 8: "C", 10: "A#", 11: "C", 13: "G", 14: "D#" },
      [2, 10],
    )),
    synth1: synthTrack("synth1", "Sharp Stab", 6, 68, synthPatternFrom(
      [1, 4, 7, 9, 12, 15],
      { 1: "G", 4: "A#", 7: "D#", 9: "G", 12: "C", 15: "A#" },
    )),
    synth2: synthTrack("synth2", "Industrial Drone", 0, 62, synthPatternFrom(
      [0, 8],
      { 0: "C", 8: "F" },
      [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14],
    )),
  },
  "Hypnotic Dub 09": {
    bpm: 122,
    drums: drumTrack("Sub Punch", 28, 74, drumPatternFrom("Sub Punch", {
      Kick: { steps: [0, 8, 11], accents: [0] },
      Snare: { steps: [4, 12] },
      OH: { steps: [2, 6, 10, 14] },
      Rim: { steps: [7, 15] },
      Tom: { steps: [13] },
    })),
    bass: synthTrack("bass", "Deep Sub", 28, 74, synthPatternFrom(
      [0, 3, 8, 11],
      { 0: "C", 3: "C", 8: "A#", 11: "G" },
      [0, 1, 8, 9],
    )),
    synth1: synthTrack("synth1", "Arp Pluck", 20, 60, synthPatternFrom(
      [2, 6, 10, 14],
      { 2: "G", 6: "A#", 10: "D#", 14: "F" },
    )),
    synth2: synthTrack("synth2", "Dark Pad", 12, 58, synthPatternFrom(
      [0, 8],
      { 0: "C", 8: "D#" },
      [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14],
    )),
  },
  "Rave Anthem 10": {
    bpm: 142,
    drums: drumTrack("Classic Kit", 0, 78, drumPatternFrom("Classic Kit", {
      Kick: { steps: [0, 4, 8, 12], accents: [0, 4, 8, 12] },
      Clap: { steps: [4, 12], accents: [4, 12] },
      CH: { steps: [0, 2, 4, 6, 8, 10, 12, 14] },
      OH: { steps: [6, 14] },
      Crash: { steps: [0, 8], accents: [0] },
      Snare: { steps: [4, 12] },
    })),
    bass: synthTrack("bass", "Gritty Saw", 0, 74, synthPatternFrom(
      [0, 2, 4, 6, 8, 10, 12, 14],
      { 0: "C", 2: "C", 4: "D#", 6: "C", 8: "G", 10: "C", 12: "A#", 14: "G" },
      [0, 8],
    )),
    synth1: synthTrack("synth1", "Detuned Lead", 0, 70, synthPatternFrom(
      [0, 2, 4, 7, 8, 10, 12, 15],
      { 0: "C", 2: "D#", 4: "G", 7: "A#", 8: "G", 10: "F", 12: "D#", 15: "C" },
      [4, 12],
    )),
    synth2: synthTrack("synth2", "Cold Strings", 0, 60, synthPatternFrom(
      [0, 8],
      { 0: "C", 8: "G" },
      [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14],
    )),
  },
}

export function createStudio(): StudioState {
  return applyGlobalPreset(createEmptyStudio(), "INIT 00")
}

export function applyGlobalPreset(state: StudioState, name: string): StudioState {
  const recipe = GLOBAL_RECIPES[name as keyof typeof GLOBAL_RECIPES] ?? GLOBAL_RECIPES["INIT 00"]
  return {
    ...state,
    preset: GLOBAL_RECIPES[name as keyof typeof GLOBAL_RECIPES] ? name : "INIT 00",
    bpm: recipe.bpm,
    drums: recipe.drums,
    bass: recipe.bass,
    synth1: recipe.synth1,
    synth2: recipe.synth2,
  }
}
