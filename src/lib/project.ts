import {
  GLOBAL_PRESETS,
  KIT_PIECES,
  NOTES,
  PATTERNS,
  STEPS,
  TRACK_PRESETS,
  WAVEFORMS,
  clamp,
  type DrumTrack,
  type DrumVoice,
  type KitPiece,
  type Note,
  type PatternId,
  type StudioState,
  type SynthTrack,
  type Waveform,
} from "@/lib/studio"
import { createStudio } from "@/lib/presets"

export type ProjectFile = {
  schemaVersion: 1
  app: "SoRadGrooveBox"
  exportedAt: string
  tempo: number
  swing: { drums: number; bass: number; synth1: number; synth2: number }
  loopEnabled: boolean
  masterVolume: number
  masterMuted: boolean
  activeGlobalPreset: string
  tracks: {
    drums: DrumTrack
    bass: SynthTrack
    synth1: SynthTrack
    synth2: SynthTrack
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback
}

function asNum(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : fallback
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback
}

function asNote(value: unknown): Note {
  return NOTES.includes(value as Note) ? (value as Note) : "C"
}

function asWave(value: unknown, fallback: Waveform): Waveform {
  return WAVEFORMS.includes(value as Waveform) ? (value as Waveform) : fallback
}

function asPattern(value: unknown): PatternId {
  return PATTERNS.includes(value as PatternId) ? (value as PatternId) : "A1"
}

function bools(value: unknown, length: number): boolean[] {
  const source = Array.isArray(value) ? value : []
  return Array.from({ length }, (_, i) => source[i] === true)
}

function notes(value: unknown): Note[] {
  const source = Array.isArray(value) ? value : []
  return Array.from({ length: STEPS }, (_, i) => asNote(source[i]))
}

function drumVoice(value: unknown, fallback: DrumVoice): DrumVoice {
  const voice = isRecord(value) ? value : {}
  return {
    steps: bools(voice.steps, STEPS),
    accents: bools(voice.accents, STEPS),
    level: asNum(voice.level, fallback.level, 0, 100),
    tune: asNum(voice.tune, fallback.tune, -12, 12),
    decay: asNum(voice.decay, fallback.decay, 0, 100),
  }
}

function drumTrack(value: unknown, fallback: DrumTrack): DrumTrack {
  const track = isRecord(value) ? value : {}
  const patterns = {} as DrumTrack["patterns"]
  const rawPatterns = isRecord(track.patterns) ? track.patterns : {}
  for (const id of PATTERNS) {
    const raw = isRecord(rawPatterns[id]) ? rawPatterns[id] : {}
    const voicesRaw = isRecord(raw.voices) ? raw.voices : {}
    const voices = {} as Record<KitPiece, DrumVoice>
    for (const piece of KIT_PIECES) voices[piece] = drumVoice(voicesRaw[piece], fallback.patterns[id].voices[piece])
    patterns[id] = { voices }
  }
  const preset = asString(track.preset, fallback.preset)
  return {
    preset: TRACK_PRESETS.drums.includes(preset as (typeof TRACK_PRESETS.drums)[number]) ? preset : fallback.preset,
    pattern: asPattern(track.pattern),
    swing: asNum(track.swing, fallback.swing, 0, 100),
    mute: asBool(track.mute, false),
    solo: asBool(track.solo, false),
    volume: asNum(track.volume, fallback.volume, 0, 100),
    kit: KIT_PIECES.includes(track.kit as KitPiece) ? (track.kit as KitPiece) : fallback.kit,
    patterns,
  }
}

function synthTrack(value: unknown, fallback: SynthTrack, presets: readonly string[]): SynthTrack {
  const track = isRecord(value) ? value : {}
  const patterns = {} as SynthTrack["patterns"]
  const rawPatterns = isRecord(track.patterns) ? track.patterns : {}
  for (const id of PATTERNS) {
    const raw = isRecord(rawPatterns[id]) ? rawPatterns[id] : {}
    patterns[id] = {
      steps: bools(raw.steps, STEPS),
      notes: notes(raw.notes),
      ties: bools(raw.ties, STEPS - 1),
    }
  }
  const preset = asString(track.preset, fallback.preset)
  return {
    preset: presets.includes(preset) ? preset : fallback.preset,
    pattern: asPattern(track.pattern),
    swing: asNum(track.swing, fallback.swing, 0, 100),
    mute: asBool(track.mute, false),
    solo: asBool(track.solo, false),
    volume: asNum(track.volume, fallback.volume, 0, 100),
    waveform: asWave(track.waveform, fallback.waveform),
    tune: asNum(track.tune, fallback.tune, -12, 12),
    cutoff: asNum(track.cutoff, fallback.cutoff, 0, 100),
    resonance: asNum(track.resonance, fallback.resonance, 0, 100),
    envMod: asNum(track.envMod, fallback.envMod, 0, 100),
    decay: asNum(track.decay, fallback.decay, 0, 100),
    patterns,
  }
}

export function serializeProject(state: StudioState): ProjectFile {
  return {
    schemaVersion: 1,
    app: "SoRadGrooveBox",
    exportedAt: new Date().toISOString(),
    tempo: state.bpm,
    swing: {
      drums: state.drums.swing,
      bass: state.bass.swing,
      synth1: state.synth1.swing,
      synth2: state.synth2.swing,
    },
    loopEnabled: state.loop,
    masterVolume: state.volume,
    masterMuted: state.muted,
    activeGlobalPreset: state.preset,
    tracks: {
      drums: state.drums,
      bass: state.bass,
      synth1: state.synth1,
      synth2: state.synth2,
    },
  }
}

export function projectFilename(state: StudioState): string {
  const slug = state.preset.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "pattern"
  return `sorad-groovebox-${slug}.json`
}

export function parseProject(raw: string, current: StudioState): StudioState {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error("Could not read that JSON file.")
  }
  if (!isRecord(data) || data.app !== "SoRadGrooveBox" || data.schemaVersion !== 1 || !isRecord(data.tracks)) {
    throw new Error("That file is not a SoRad Groovebox project.")
  }
  const fallback = createStudio()
  const tracks = data.tracks
  const swing = isRecord(data.swing) ? data.swing : {}
  const drums = drumTrack(tracks.drums, fallback.drums)
  const bass = synthTrack(tracks.bass, fallback.bass, TRACK_PRESETS.bass)
  const synth1 = synthTrack(tracks.synth1, fallback.synth1, TRACK_PRESETS.synth1)
  const synth2 = synthTrack(tracks.synth2, fallback.synth2, TRACK_PRESETS.synth2)
  const preset = asString(data.activeGlobalPreset, current.preset)
  return {
    ...current,
    preset: GLOBAL_PRESETS.includes(preset as (typeof GLOBAL_PRESETS)[number]) ? preset : current.preset,
    bpm: asNum(data.tempo, current.bpm, 60, 200),
    loop: asBool(data.loopEnabled, current.loop),
    volume: asNum(data.masterVolume, current.volume, 0, 100),
    muted: asBool(data.masterMuted, current.muted),
    drums: { ...drums, swing: asNum(swing.drums, drums.swing, 0, 100) },
    bass: { ...bass, swing: asNum(swing.bass, bass.swing, 0, 100) },
    synth1: { ...synth1, swing: asNum(swing.synth1, synth1.swing, 0, 100) },
    synth2: { ...synth2, swing: asNum(swing.synth2, synth2.swing, 0, 100) },
  }
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
