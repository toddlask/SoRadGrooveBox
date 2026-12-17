import { defaultDrone, type DronePresetId, type DroneState } from "./drone"
import { defaultGrowl, withGrowlTone, type GrowlState } from "./growl"
import { defaultGuitar, withGuitarTone, type GuitarState } from "./guitar"
import { chordMidis, resolveArpMidis, SCALE_INTERVALS } from "./harmony"
import { defaultStack, withStackTone, type StackState, type StackTone } from "./stack"
import { cutoffToSlider } from "./timing"
import {
  createBlank,
  isBassWave,
  isFilterMode,
  isFilterTarget,
  isPatternId,
  studioReducer,
} from "./studio"
import {
  ARP_DIRECTIONS,
  ARP_RATES,
  HITS,
  MACHINE_IDS,
  PATTERN_IDS,
  PUNCH_VOICES,
  SCALE_IDS,
  SONG_LENGTH,
  STEP_COUNT,
  WARM_VOICES,
  type ArpDirection,
  type ArpRate,
  type BassPattern,
  type BassSlot,
  type BassStep,
  type BassTone,
  type BassWave,
  type FilterState,
  type Hit,
  type KitPattern,
  type PatternId,
  type PlayMode,
  type ScaleId,
  type Slot,
  type SongBar,
  type Strip,
  type StudioState,
  type VoiceSetting,
} from "./types"

export const STORAGE_KEY = "sorad-groovebox.v2"
export const LEGACY_KEY = "sorad-groovebox.v1"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function isScaleId(value: unknown): value is ScaleId {
  return typeof value === "string" && (SCALE_IDS as readonly string[]).includes(value)
}

function isDirection(value: unknown): value is ArpDirection {
  return typeof value === "string" && (ARP_DIRECTIONS as readonly string[]).includes(value)
}

function isRate(value: unknown): value is ArpRate {
  return typeof value === "number" && (ARP_RATES as readonly number[]).includes(value)
}

function isMode(value: unknown): value is PlayMode {
  return value === "pattern" || value === "song"
}

function isHit(value: unknown): value is Hit {
  return typeof value === "string" && (HITS as readonly string[]).includes(value)
}

function isBoolRow(value: unknown): value is boolean[] {
  return Array.isArray(value) && value.length === STEP_COUNT && value.every((cell) => typeof cell === "boolean")
}

function readHitRow(value: unknown): Hit[] | null {
  if (!Array.isArray(value) || value.length !== STEP_COUNT || !value.every(isHit)) return null
  return value
}

function readBassStep(value: unknown): BassStep | null {
  if (!isRecord(value)) return null
  if (!isFiniteNumber(value.midi) || !Number.isInteger(value.midi)) return null
  if (typeof value.gate !== "boolean" || typeof value.accent !== "boolean" || typeof value.slide !== "boolean") {
    return null
  }
  return { midi: value.midi, gate: value.gate, accent: value.accent, slide: value.slide }
}

function readBassPattern(value: unknown): BassPattern | null {
  if (!isRecord(value) || typeof value.shuffle !== "boolean" || !Array.isArray(value.steps)) return null
  if (value.steps.length !== STEP_COUNT) return null
  const steps: BassStep[] = []
  for (const step of value.steps) {
    const parsed = readBassStep(step)
    if (!parsed) return null
    steps.push(parsed)
  }
  return { shuffle: value.shuffle, steps }
}

function readPatternMap<T>(
  value: unknown,
  read: (entry: unknown) => T | null,
): Record<PatternId, T> | null {
  if (!isRecord(value)) return null
  const patterns = {} as Record<PatternId, T>
  for (const id of PATTERN_IDS) {
    const parsed = read(value[id])
    if (!parsed) return null
    patterns[id] = parsed
  }
  return patterns
}

function readVoice(value: unknown): VoiceSetting | null {
  if (!isRecord(value)) return null
  if (!isFiniteNumber(value.level) || !isFiniteNumber(value.tune) || !isFiniteNumber(value.decay)) return null
  if (typeof value.mute !== "boolean") return null
  return { level: value.level, tune: value.tune, decay: value.decay, mute: value.mute }
}

function readVoices<V extends string>(value: unknown, ids: readonly V[]): Record<V, VoiceSetting> | null {
  if (!isRecord(value)) return null
  const voices = {} as Record<V, VoiceSetting>
  for (const id of ids) {
    const parsed = readVoice(value[id])
    if (!parsed) return null
    voices[id] = parsed
  }
  return voices
}

function readKit<V extends string>(value: unknown, ids: readonly V[]): KitPattern<V> | null {
  if (!isRecord(value) || typeof value.shuffle !== "boolean" || !isRecord(value.lanes)) return null
  if (!Array.isArray(value.accents) || value.accents.length !== STEP_COUNT) return null
  if (!value.accents.every((cell) => typeof cell === "boolean")) return null
  const lanes = {} as Record<V, Hit[]>
  for (const id of ids) {
    const row = readHitRow(value.lanes[id])
    if (!row) return null
    lanes[id] = row
  }
  return { shuffle: value.shuffle, accents: value.accents, lanes }
}

function readTone(value: unknown): BassTone | null {
  if (!isRecord(value) || !isBassWave(String(value.wave))) return null
  if (
    !isFiniteNumber(value.tune) ||
    !isFiniteNumber(value.cutoff) ||
    !isFiniteNumber(value.resonance) ||
    !isFiniteNumber(value.envMod) ||
    !isFiniteNumber(value.decay) ||
    !isFiniteNumber(value.accent)
  ) {
    return null
  }
  return {
    wave: value.wave as BassWave,
    tune: value.tune,
    cutoff: value.cutoff,
    resonance: value.resonance,
    envMod: value.envMod,
    decay: value.decay,
    accent: value.accent,
  }
}

function readStrip(value: unknown): Strip | null {
  if (!isRecord(value)) return null
  if (!isFiniteNumber(value.level) || !isFiniteNumber(value.pan) || !isFiniteNumber(value.delay)) return null
  if (typeof value.on !== "boolean") return null
  return { level: value.level, pan: value.pan, delay: value.delay, on: value.on }
}

function readSlot(value: unknown): Slot | null {
  if (!isRecord(value) || typeof value.pattern !== "string" || !isPatternId(value.pattern)) return null
  if (typeof value.enabled !== "boolean") return null
  return { pattern: value.pattern, enabled: value.enabled }
}

function readBassSlot(value: unknown): BassSlot | null {
  const slot = readSlot(value)
  if (!slot || !isRecord(value)) return null
  if (value.tone === null) return { ...slot, tone: null }
  const tone = readTone(value.tone)
  if (!tone) return null
  return { ...slot, tone }
}

function readSongBar(value: unknown): SongBar | null {
  if (!isRecord(value)) return null
  const bassA = readBassSlot(value.bassA)
  const bassB = readBassSlot(value.bassB)
  const warm = readSlot(value.warm)
  const punch = readSlot(value.punch)
  if (!bassA || !bassB || !warm || !punch) return null
  return { bassA, bassB, warm, punch }
}

function readFilter(value: unknown): FilterState | null {
  if (!isRecord(value)) return null
  if (typeof value.target !== "string" || !isFilterTarget(value.target)) return null
  if (typeof value.mode !== "string" || !isFilterMode(value.mode)) return null
  if (
    !isFiniteNumber(value.frequency) ||
    !isFiniteNumber(value.resonance) ||
    !isFiniteNumber(value.amount) ||
    !isFiniteNumber(value.decay)
  ) {
    return null
  }
  const steps = readHitRow(value.steps)
  if (!steps) return null
  return {
    target: value.target,
    mode: value.mode,
    frequency: value.frequency,
    resonance: value.resonance,
    amount: value.amount,
    decay: value.decay,
    steps,
  }
}

export function parseStudio(value: unknown): StudioState | null {
  if (!isRecord(value) || value.version !== 2) return null
  if (!isFiniteNumber(value.bpm) || !isFiniteNumber(value.shuffle)) return null
  if (!isMode(value.mode)) return null
  if (!isFiniteNumber(value.loopStart) || !isFiniteNumber(value.loopBars) || !isFiniteNumber(value.songIndex)) {
    return null
  }
  if (!isRecord(value.bassA) || !isRecord(value.bassB) || !isRecord(value.warm) || !isRecord(value.punch)) {
    return null
  }
  const bassAPatterns = readPatternMap(value.bassA.patterns, readBassPattern)
  const bassBPatterns = readPatternMap(value.bassB.patterns, readBassPattern)
  const warmPatterns = readPatternMap(value.warm.patterns, (entry) => readKit(entry, WARM_VOICES))
  const punchPatterns = readPatternMap(value.punch.patterns, (entry) => readKit(entry, PUNCH_VOICES))
  const warmVoices = readVoices(value.warm.voices, WARM_VOICES)
  const punchVoices = readVoices(value.punch.voices, PUNCH_VOICES)
  const bassATone = readTone(value.bassA.tone)
  const bassBTone = readTone(value.bassB.tone)
  if (
    !bassAPatterns ||
    !bassBPatterns ||
    !warmPatterns ||
    !punchPatterns ||
    !warmVoices ||
    !punchVoices ||
    !bassATone ||
    !bassBTone
  ) {
    return null
  }
  if (typeof value.bassA.selected !== "string" || !isPatternId(value.bassA.selected)) return null
  if (typeof value.bassB.selected !== "string" || !isPatternId(value.bassB.selected)) return null
  if (typeof value.warm.selected !== "string" || !isPatternId(value.warm.selected)) return null
  if (typeof value.punch.selected !== "string" || !isPatternId(value.punch.selected)) return null
  if (typeof value.bassA.enabled !== "boolean" || typeof value.bassB.enabled !== "boolean") return null
  if (typeof value.warm.enabled !== "boolean" || typeof value.punch.enabled !== "boolean") return null
  if (!isRecord(value.mixer)) return null
  const strips = {} as StudioState["mixer"]
  for (const id of MACHINE_IDS) {
    const parsed = readStrip(value.mixer[id])
    if (!parsed) return null
    strips[id] = parsed
  }
  if (!isFiniteNumber(value.mixer.master)) return null
  if (!isRecord(value.delay) || !isFiniteNumber(value.delay.steps) || !isFiniteNumber(value.delay.feedback)) {
    return null
  }
  if (!isRecord(value.distortion)) return null
  if (!isFiniteNumber(value.distortion.amount) || !isFiniteNumber(value.distortion.shape)) return null
  if (
    typeof value.distortion.bassA !== "boolean" ||
    typeof value.distortion.bassB !== "boolean" ||
    typeof value.distortion.warm !== "boolean" ||
    typeof value.distortion.punch !== "boolean"
  ) {
    return null
  }
  if (!isRecord(value.compressor) || !isFiniteNumber(value.compressor.amount) || !isFiniteNumber(value.compressor.threshold)) {
    return null
  }
  const filter = readFilter(value.filter)
  if (!filter) return null
  if (!Array.isArray(value.song) || value.song.length !== SONG_LENGTH) return null
  const song: SongBar[] = []
  for (const bar of value.song) {
    const parsed = readSongBar(bar)
    if (!parsed) return null
    song.push(parsed)
  }
  if (!isFiniteNumber(value.keyboardOctave) || !Number.isInteger(value.keyboardOctave)) return null

  const draft: StudioState = {
    version: 2,
    bpm: value.bpm,
    shuffle: value.shuffle,
    mode: value.mode,
    loopStart: value.loopStart,
    loopBars: value.loopBars,
    songIndex: value.songIndex,
    bassA: {
      patterns: bassAPatterns,
      tone: bassATone,
      selected: value.bassA.selected,
      enabled: value.bassA.enabled,
    },
    bassB: {
      patterns: bassBPatterns,
      tone: bassBTone,
      selected: value.bassB.selected,
      enabled: value.bassB.enabled,
    },
    warm: {
      patterns: warmPatterns,
      voices: warmVoices,
      selected: value.warm.selected,
      enabled: value.warm.enabled,
    },
    punch: {
      patterns: punchPatterns,
      voices: punchVoices,
      selected: value.punch.selected,
      enabled: value.punch.enabled,
    },
    mixer: { ...strips, master: value.mixer.master },
    delay: { steps: value.delay.steps, feedback: value.delay.feedback },
    distortion: {
      amount: value.distortion.amount,
      shape: value.distortion.shape,
      bassA: value.distortion.bassA,
      bassB: value.distortion.bassB,
      warm: value.distortion.warm,
      punch: value.distortion.punch,
    },
    compressor: { amount: value.compressor.amount, threshold: value.compressor.threshold },
    filter,
    song,
    keyboardOctave: value.keyboardOctave,
    stack: readStack(value.stack),
    drone: readDrone(value.drone),
    growl: readGrowl(value.growl),
    guitar: readGuitar(value.guitar),
  }
  return studioReducer(studioReducer(draft, { type: "bpm", bpm: draft.bpm }), {
    type: "shuffle",
    shuffle: draft.shuffle,
  })
}

function readStack(value: unknown): StackState {
  if (value === undefined) return defaultStack()
  if (!isRecord(value) || typeof value.enabled !== "boolean" || typeof value.preset !== "string") {
    return defaultStack()
  }
  if (!Array.isArray(value.steps) || value.steps.length !== STEP_COUNT) return defaultStack()
  const steps: BassStep[] = []
  for (const step of value.steps) {
    const parsed = readBassStep(step)
    if (!parsed) return defaultStack()
    steps.push(parsed)
  }
  if (!isRecord(value.tone)) return defaultStack()
  return { enabled: value.enabled, preset: value.preset, tone: withStackTone(defaultStack().tone, value.tone as Partial<StackTone>), steps }
}

function readGrowl(value: unknown): GrowlState {
  const fallback = defaultGrowl()
  if (!isRecord(value) || typeof value.enabled !== "boolean") return fallback
  if (!Array.isArray(value.steps) || value.steps.length !== STEP_COUNT) return fallback
  const steps: BassStep[] = []
  for (const step of value.steps) {
    const parsed = readBassStep(step)
    if (!parsed) return fallback
    steps.push(parsed)
  }
  if (!isRecord(value.tone)) return fallback
  return { enabled: value.enabled, tone: withGrowlTone(fallback.tone, value.tone as Partial<GrowlState["tone"]>), steps }
}

function readGuitar(value: unknown): GuitarState {
  const fallback = defaultGuitar()
  if (!isRecord(value) || typeof value.enabled !== "boolean") return fallback
  if (!Array.isArray(value.steps) || value.steps.length !== STEP_COUNT) return fallback
  const steps: BassStep[] = []
  for (const step of value.steps) {
    const parsed = readBassStep(step)
    if (!parsed) return fallback
    steps.push(parsed)
  }
  if (!isRecord(value.tone)) return fallback
  return { enabled: value.enabled, tone: withGuitarTone(fallback.tone, value.tone as Partial<GuitarState["tone"]>), steps }
}

function readDrone(value: unknown): DroneState {
  if (value === undefined) return defaultDrone()
  if (!isRecord(value) || typeof value.enabled !== "boolean" || typeof value.drift !== "boolean") return defaultDrone()
  if (!isFiniteNumber(value.width) || !isFiniteNumber(value.phase) || !isDronePreset(value.preset)) return defaultDrone()
  if (!isNumberRow(value.levels) || !isNumberRow(value.home)) return defaultDrone()
  return {
    enabled: value.enabled,
    levels: value.levels,
    home: value.home,
    width: value.width,
    drift: value.drift,
    phase: value.phase,
    preset: value.preset,
  }
}

function isNumberRow(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === 8 && value.every(isFiniteNumber)
}

function isDronePreset(value: unknown): value is DronePresetId {
  return value === "hum" || value === "choir" || value === "space" || value === "aurora"
}

const LEGACY_DRUMS = ["kick", "snare", "hat", "openHat", "perc"] as const

function parseLegacy(value: unknown): {
  bpm: number
  swing: number
  drums: Record<(typeof LEGACY_DRUMS)[number], boolean[]>
  synth: { waveform: string; cutoff: number; resonance: number; decay: number }
  keyboardOctave: number
  arpOctave: number
  root: number
  scale: ScaleId
  chordDegree: number
  chordSize: 3 | 4
  spreadOctave: boolean
  direction: ArpDirection
  rate: ArpRate
  arpSteps: (number | null)[]
  arpEnabled: boolean
} | null {
  if (!isRecord(value)) return null
  if (!isRecord(value.drums) || !isRecord(value.synth)) return null
  const drums = {} as Record<(typeof LEGACY_DRUMS)[number], boolean[]>
  for (const id of LEGACY_DRUMS) {
    if (!isBoolRow(value.drums[id])) return null
    drums[id] = value.drums[id]
  }
  if (typeof value.synth.waveform !== "string") return null
  if (
    !isFiniteNumber(value.synth.cutoff) ||
    !isFiniteNumber(value.synth.resonance) ||
    !isFiniteNumber(value.synth.decay)
  ) {
    return null
  }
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
  if (!Array.isArray(value.arpSteps) || value.arpSteps.length !== STEP_COUNT) return null
  const arpSteps: (number | null)[] = []
  for (const cell of value.arpSteps) {
    if (cell === null) {
      arpSteps.push(null)
      continue
    }
    if (typeof cell !== "number" || !Number.isInteger(cell) || cell < 0) return null
    arpSteps.push(cell)
  }
  return {
    bpm: value.bpm,
    swing: value.swing,
    drums,
    synth: {
      waveform: value.synth.waveform,
      cutoff: value.synth.cutoff,
      resonance: value.synth.resonance,
      decay: value.synth.decay,
    },
    keyboardOctave: value.keyboardOctave,
    arpOctave: value.arpOctave,
    root: value.root,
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

export function migrateLegacy(value: unknown): StudioState | null {
  const legacy = parseLegacy(value)
  if (!legacy) return null
  const studio = createBlank()
  const midis = resolveArpMidis(
    legacy.arpSteps,
    chordMidis({
      rootPc: legacy.root,
      octave: legacy.arpOctave,
      scale: SCALE_INTERVALS[legacy.scale],
      degree: legacy.chordDegree,
      toneCount: legacy.chordSize,
      spreadOctave: legacy.spreadOctave,
    }),
  )
  const steps: BassStep[] = midis.map((midi, index) => ({
    midi: midi ?? 36,
    gate: midi !== null,
    accent: midi !== null && index % 4 === 0,
    slide: false,
  }))
  const warm = studio.warm.patterns.A1
  const lanes = { ...warm.lanes }
  lanes.kick = legacy.drums.kick.map((on) => (on ? "hard" : "off"))
  lanes.snare = legacy.drums.snare.map((on) => (on ? "hard" : "off"))
  lanes.hat = legacy.drums.hat.map((on) => (on ? "hard" : "off"))
  lanes.openHat = legacy.drums.openHat.map((on) => (on ? "hard" : "off"))
  lanes.cowbell = legacy.drums.perc.map((on) => (on ? "hard" : "off"))
  const resonance = Math.round(((legacy.synth.resonance - 0.2) / 13.8) * 100)
  const decay = Math.round(((legacy.synth.decay - 0.02) / 1.48) * 100)
  const migrated: StudioState = {
    ...studio,
      bpm: legacy.bpm,
      shuffle: legacy.swing,
      bassA: {
        ...studio.bassA,
        enabled: legacy.arpEnabled,
        patterns: {
          ...studio.bassA.patterns,
          A1: { shuffle: false, steps },
        },
        tone: {
          ...studio.bassA.tone,
          wave: legacy.synth.waveform === "square" ? "square" : "sawtooth",
          cutoff: cutoffToSlider(legacy.synth.cutoff),
          resonance,
          decay,
        },
      },
      bassB: { ...studio.bassB, enabled: false },
      warm: {
        ...studio.warm,
        enabled: true,
        patterns: { ...studio.warm.patterns, A1: { ...warm, lanes } },
      },
      punch: { ...studio.punch, enabled: false },
      keyboardOctave: legacy.keyboardOctave,
      mode: "pattern" as const,
  }
  return studioReducer(
    studioReducer(
      studioReducer(migrated, { type: "bpm", bpm: legacy.bpm }),
      { type: "shuffle", shuffle: legacy.swing },
    ),
    {
      type: "bass-tone",
      line: "bassA",
      patch: {
        wave: legacy.synth.waveform === "square" ? "square" : "sawtooth",
        cutoff: cutoffToSlider(legacy.synth.cutoff),
        resonance,
        decay,
      },
    },
  )
}

export function saveStudio(state: StudioState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function loadStudio(): StudioState | null {
  try {
    const current = localStorage.getItem(STORAGE_KEY)
    if (current) return parseStudio(JSON.parse(current) as unknown)
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (!legacy) return null
    return migrateLegacy(JSON.parse(legacy) as unknown)
  } catch {
    return null
  }
}
