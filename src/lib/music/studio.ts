import { advanceDrone, droneFromPreset, type DronePresetId, type DroneState } from "./drone"
import { defaultGrowl, withGrowlTone, type GrowlState, type GrowlTone } from "./growl"
import { defaultGuitar, withGuitarTone, type GuitarState, type GuitarTone } from "./guitar"
import { defaultStack, stackPreset, stepStackPreset, withStackTone, type StackState, type StackTone } from "./stack"
import { clamp, clampBpm, clampSwing } from "./timing"
import {
  FILTER_RHYTHMS,
  PATTERN_IDS,
  PUNCH_VOICES,
  SONG_LENGTH,
  STEP_COUNT,
  WARM_VOICES,
  assertNever,
  type BassEvent,
  type BassId,
  type BassMachine,
  type BassPattern,
  type BassSlot,
  type BassStep,
  type BassTone,
  type BassWave,
  type CompressorState,
  type DelayState,
  type DistortionState,
  type FilterMode,
  type FilterRhythm,
  type FilterState,
  type FilterTarget,
  type Hit,
  type KitId,
  type KitPattern,
  type MachineId,
  type PatternId,
  type PlayMode,
  type PunchVoice,
  type Slot,
  type SongBar,
  type Strip,
  type StudioState,
  type VoiceSetting,
  type WarmVoice,
} from "./types"

export const PATTERN_TRACKS = ["bassA", "bassB", "warm", "punch", "stack", "drone", "growl", "guitar"] as const
export type PatternTrack = (typeof PATTERN_TRACKS)[number]

export type StudioAction =
  | { type: "bpm"; bpm: number }
  | { type: "shuffle"; shuffle: number }
  | { type: "mode"; mode: PlayMode }
  | { type: "loop-start"; bar: number }
  | { type: "loop-bars"; bars: number }
  | { type: "select-bar"; bar: number }
  | { type: "select-pattern"; machine: MachineId; pattern: PatternId }
  | { type: "machine-enabled"; machine: MachineId; enabled: boolean }
  | { type: "bass-step"; line: BassId; step: number; patch: Partial<BassStep> }
  | { type: "bass-tone"; line: BassId; patch: Partial<BassTone> }
  | { type: "clear-bass-tone"; line: BassId }
  | { type: "bass-shuffle"; line: BassId; shuffle: boolean }
  | { type: "cycle-warm"; voice: WarmVoice; step: number }
  | { type: "cycle-punch"; voice: PunchVoice; step: number }
  | { type: "toggle-accent"; kit: KitId; step: number }
  | { type: "kit-shuffle"; kit: KitId; shuffle: boolean }
  | { type: "voice-warm"; voice: WarmVoice; patch: Partial<VoiceSetting> }
  | { type: "voice-punch"; voice: PunchVoice; patch: Partial<VoiceSetting> }
  | { type: "clear-pattern"; machine: MachineId }
  | { type: "duplicate-pattern"; machine: MachineId }
  | { type: "paste-bass"; line: BassId; pattern: BassPattern }
  | { type: "paste-warm"; pattern: KitPattern<WarmVoice> }
  | { type: "paste-punch"; pattern: KitPattern<PunchVoice> }
  | { type: "random-pattern"; track: PatternTrack }
  | { type: "keyboard-octave"; octave: number }
  | { type: "strip"; channel: MachineId; patch: Partial<Strip> }
  | { type: "master"; level: number }
  | { type: "delay"; patch: Partial<DelayState> }
  | { type: "distortion"; patch: Partial<DistortionState> }
  | { type: "compressor"; patch: Partial<CompressorState> }
  | { type: "filter"; patch: Partial<Omit<FilterState, "steps">> }
  | { type: "filter-step"; step: number }
  | { type: "filter-rhythm"; rhythm: FilterRhythm }
  | { type: "stack-enabled"; enabled: boolean }
  | { type: "stack-tone"; patch: Partial<StackTone> }
  | { type: "stack-step"; step: number; patch: Partial<BassStep> }
  | { type: "growl-enabled"; enabled: boolean }
  | { type: "growl-tone"; patch: Partial<GrowlTone> }
  | { type: "growl-step"; step: number; patch: Partial<BassStep> }
  | { type: "guitar-enabled"; enabled: boolean }
  | { type: "guitar-tone"; patch: Partial<GuitarTone> }
  | { type: "guitar-step"; step: number; patch: Partial<BassStep> }
  | { type: "stack-preset"; id: string }
  | { type: "stack-step-preset"; direction: 1 | -1 }
  | { type: "drone-enabled"; enabled: boolean }
  | { type: "drone-width"; width: number }
  | { type: "drone-drift"; drift: boolean }
  | { type: "drone-preset"; id: DronePresetId }
  | { type: "drone-band"; index: number; value: number }
  | { type: "drone-tick" }
  | { type: "replace"; state: StudioState }

/** Pattern edits and preset loads. Transport changes stay out of the history. */
const HISTORY_EDITS: ReadonlySet<StudioAction["type"]> = new Set([
  "bass-step",
  "bass-shuffle",
  "cycle-warm",
  "cycle-punch",
  "toggle-accent",
  "kit-shuffle",
  "clear-pattern",
  "duplicate-pattern",
  "paste-bass",
  "paste-warm",
  "paste-punch",
  "stack-step",
  "growl-step",
  "guitar-step",
  "random-pattern",
  "drone-band",
  "stack-preset",
  "stack-step-preset",
  "drone-preset",
  "replace",
])

export function isHistoryEdit(action: StudioAction): boolean {
  return HISTORY_EDITS.has(action.type)
}

export type EditHistory = { undo: StudioState[]; redo: StudioState[] }

const HISTORY_LIMIT = 40

export function emptyHistory(): EditHistory {
  return { undo: [], redo: [] }
}

export function recordEdit(history: EditHistory, before: StudioState): EditHistory {
  const undo = history.undo.length >= HISTORY_LIMIT ? history.undo.slice(1) : history.undo.slice()
  undo.push(before)
  return { undo, redo: [] }
}

export function undoEdit(
  history: EditHistory,
  current: StudioState,
): { history: EditHistory; state: StudioState } | null {
  const state = history.undo[history.undo.length - 1]
  if (!state) return null
  return { history: { undo: history.undo.slice(0, -1), redo: [...history.redo, current] }, state }
}

export function redoEdit(
  history: EditHistory,
  current: StudioState,
): { history: EditHistory; state: StudioState } | null {
  const state = history.redo[history.redo.length - 1]
  if (!state) return null
  return { history: { undo: [...history.undo, current], redo: history.redo.slice(0, -1) }, state }
}

export function isPatternId(value: string): value is PatternId {
  return (PATTERN_IDS as readonly string[]).includes(value)
}

export function bassCutoffHz(amount: number): number {
  const t = clamp(amount, 0, 100) / 100
  return Math.round(80 * 100 ** t)
}

export function bassDecaySeconds(amount: number): number {
  return 0.04 + (clamp(amount, 0, 100) / 100) * 0.55
}

export function hitGain(hit: Exclude<Hit, "off">, accent: boolean, kit: KitId): number {
  const base = hit === "hard" ? 1 : 0.46
  const boost = accent ? (kit === "punch" ? 1.65 : 1.4) : 1
  return base * boost
}

export function nextHit(hit: Hit): Hit {
  switch (hit) {
    case "off":
      return "soft"
    case "soft":
      return "hard"
    case "hard":
      return "off"
    default:
      return assertNever(hit)
  }
}

function lane(pattern: string): Hit[] {
  return pattern
    .padEnd(STEP_COUNT, ".")
    .slice(0, STEP_COUNT)
    .split("")
    .map((cell) => {
      if (cell === "x" || cell === "X") return "hard"
      if (cell === "o" || cell === "O") return "soft"
      return "off"
    })
}

function emptyLane(): Hit[] {
  return Array.from({ length: STEP_COUNT }, () => "off" as const)
}

function flags(pattern: string): boolean[] {
  return lane(pattern).map((hit) => hit !== "off")
}

export function emptyBassPattern(shuffle = false): BassPattern {
  return {
    shuffle,
    steps: Array.from({ length: STEP_COUNT }, () => ({
      midi: 36,
      gate: false,
      accent: false,
      slide: false,
    })),
  }
}

function emptyWarmPattern(shuffle = true): KitPattern<WarmVoice> {
  const lanes = {} as Record<WarmVoice, Hit[]>
  for (const voice of WARM_VOICES) lanes[voice] = emptyLane()
  return { shuffle, accents: flags(""), lanes }
}

function emptyPunchPattern(shuffle = true): KitPattern<PunchVoice> {
  const lanes = {} as Record<PunchVoice, Hit[]>
  for (const voice of PUNCH_VOICES) lanes[voice] = emptyLane()
  return { shuffle, accents: flags(""), lanes }
}

function bassPatterns(seed: Partial<Record<PatternId, BassPattern>>): Record<PatternId, BassPattern> {
  const patterns = {} as Record<PatternId, BassPattern>
  for (const id of PATTERN_IDS) patterns[id] = seed[id] ?? emptyBassPattern()
  return patterns
}

function warmPatterns(
  seed: Partial<Record<PatternId, KitPattern<WarmVoice>>>,
): Record<PatternId, KitPattern<WarmVoice>> {
  const patterns = {} as Record<PatternId, KitPattern<WarmVoice>>
  for (const id of PATTERN_IDS) patterns[id] = seed[id] ?? emptyWarmPattern()
  return patterns
}

function punchPatterns(
  seed: Partial<Record<PatternId, KitPattern<PunchVoice>>>,
): Record<PatternId, KitPattern<PunchVoice>> {
  const patterns = {} as Record<PatternId, KitPattern<PunchVoice>>
  for (const id of PATTERN_IDS) patterns[id] = seed[id] ?? emptyPunchPattern()
  return patterns
}

const VOICE_LEVEL: Record<WarmVoice | PunchVoice, number> = {
  kick: 90,
  snare: 72,
  clap: 66,
  hat: 46,
  openHat: 52,
  lowTom: 64,
  midTom: 60,
  highTom: 56,
  rim: 54,
  cowbell: 48,
  cymbal: 44,
  crash: 50,
  ride: 46,
}

function voiceSettings<V extends WarmVoice | PunchVoice>(ids: readonly V[]): Record<V, VoiceSetting> {
  const settings = {} as Record<V, VoiceSetting>
  for (const id of ids) {
    settings[id] = { level: VOICE_LEVEL[id], tune: 0, decay: id === "kick" ? 58 : 50, mute: false }
  }
  return settings
}

export function rhythmSteps(rhythm: FilterRhythm): Hit[] {
  switch (rhythm) {
    case "bar":
      return lane("X...............")
    case "halves":
      return lane("X.......X.......")
    case "beats":
      return lane("X...X...X...X...")
    case "eighths":
      return lane("X.X.X.X.X.X.X.X.")
    case "sixteenths":
      return lane("XXXXXXXXXXXXXXXX")
    case "tresillo":
      return lane("X..X..X.X..X..X.")
    case "syncopated":
      return lane("X.x.X..xX..x.X.x")
    default:
      return assertNever(rhythm)
  }
}

function defaultFilter(): FilterState {
  return {
    target: "off",
    mode: "lowpass",
    frequency: 42,
    resonance: 36,
    amount: 58,
    decay: 48,
    steps: rhythmSteps("eighths"),
  }
}

function strip(level: number, delay = 0): Strip {
  return { level, pan: 0, delay, on: true }
}

export const ROUND_BASS: BassTone = {
  wave: "sawtooth",
  tune: 0,
  cutoff: 38,
  resonance: 46,
  envMod: 40,
  decay: 48,
  accent: 64,
}

export const ACID_BASS: BassTone = {
  wave: "sawtooth",
  tune: 0,
  cutoff: 32,
  resonance: 76,
  envMod: 72,
  decay: 36,
  accent: 78,
}

function slot(pattern: PatternId, enabled: boolean): Slot {
  return { pattern, enabled }
}

function bassSlot(pattern: PatternId, enabled: boolean, tone: BassTone | null = null): BassSlot {
  return { pattern, enabled, tone }
}

function songBars(bars: SongBar[]): SongBar[] {
  const fallback = bars[0] ?? {
    bassA: bassSlot("A1", true),
    bassB: bassSlot("A1", true),
    warm: slot("A1", true),
    punch: slot("A1", true),
  }
  return Array.from({ length: SONG_LENGTH }, (_, index) => bars[index] ?? fallback)
}

function clampIndex(value: number, length: number): number {
  if (!Number.isInteger(value)) return 0
  return Math.min(length - 1, Math.max(0, value))
}

function clampUnit(value: number): number {
  return clamp(Math.round(value), 0, 100)
}

function clampMidi(midi: number): number {
  if (!Number.isFinite(midi)) return 36
  return Math.min(84, Math.max(24, Math.round(midi)))
}

function clampTune(tune: number): number {
  if (!Number.isFinite(tune)) return 0
  return clamp(Math.round(tune), -12, 12)
}

function clampPan(pan: number): number {
  return clamp(Math.round(pan), -100, 100)
}

function clampOctave(octave: number, fallback: number): number {
  if (!Number.isInteger(octave)) return fallback
  return Math.min(6, Math.max(1, octave))
}

function clampLoop(start: number, bars: number): { loopStart: number; loopBars: number } {
  const loopStart = clampIndex(start, SONG_LENGTH)
  const loopBars = Math.min(SONG_LENGTH - loopStart, Math.max(1, Math.round(bars) || 1))
  return { loopStart, loopBars }
}

export function nextSongBar(loopStart: number, loopBars: number, bar: number): number {
  const loop = clampLoop(loopStart, loopBars)
  const end = loop.loopStart + loop.loopBars
  if (bar < loop.loopStart || bar >= end) return loop.loopStart
  const next = bar + 1
  return next >= end ? loop.loopStart : next
}

type Rng = () => number

function roll(rng: Rng, span: number): number {
  return Math.floor(rng() * span)
}

function randomSteps(rng: Rng, low: number, high: number): BassStep[] {
  return Array.from({ length: STEP_COUNT }, () => {
    const gate = rng() < 0.62
    return {
      midi: low + roll(rng, high - low + 1),
      gate,
      accent: gate && rng() < 0.34,
      slide: gate && rng() < 0.22,
    }
  })
}

function randomHit(rng: Rng, chance: number): Hit {
  if (rng() >= chance) return "off"
  return rng() < 0.7 ? "hard" : "soft"
}

function randomKit<V extends string>(pattern: KitPattern<V>, voices: readonly V[], rng: Rng): KitPattern<V> {
  const lanes = {} as Record<V, Hit[]>
  for (const voice of voices) {
    lanes[voice] = Array.from({ length: STEP_COUNT }, (_, step) => {
      const downbeat = step % 4 === 0
      const backbeat = step % 8 === 4
      if (voice === "kick") return randomHit(rng, downbeat ? 0.85 : 0.12)
      if (voice === "snare" || voice === "clap") return randomHit(rng, backbeat ? 0.8 : 0.08)
      if (voice === "hat") return randomHit(rng, step % 2 === 1 ? 0.72 : 0.28)
      return randomHit(rng, 0.08)
    })
  }
  return {
    shuffle: pattern.shuffle,
    accents: Array.from({ length: STEP_COUNT }, (_, step) => step % 4 === 0 && rng() < 0.5),
    lanes,
  }
}

/** Replace one track's pattern. Bass, drums, and the stack get note or hit steps. The drone gets new band levels. */
export function randomPattern(state: StudioState, track: PatternTrack, rng: Rng = Math.random): StudioState {
  switch (track) {
    case "bassA":
    case "bassB": {
      const current = state[track].patterns[state[track].selected]
      const low = track === "bassA" ? 36 : 40
      const high = track === "bassA" ? 60 : 67
      return updateBass(state, track, { shuffle: current.shuffle, steps: randomSteps(rng, low, high) })
    }
    case "warm":
      return updateWarm(state, randomKit(state.warm.patterns[state.warm.selected], WARM_VOICES, rng))
    case "punch":
      return updatePunch(state, randomKit(state.punch.patterns[state.punch.selected], PUNCH_VOICES, rng))
    case "stack":
      return { ...state, stack: { ...state.stack, steps: randomSteps(rng, 48, 76) } }
    case "growl":
      return { ...state, growl: { ...state.growl, steps: randomSteps(rng, 43, 72) } }
    case "guitar":
      return { ...state, guitar: { ...state.guitar, steps: randomSteps(rng, 52, 84) } }
    case "drone": {
      const home = Array.from({ length: 8 }, () => roll(rng, 101))
      return { ...state, drone: { ...state.drone, home, levels: [...home], phase: 0 } }
    }
    default:
      return assertNever(track)
  }
}

export function bassLine(
  notes: readonly (number | null)[],
  slides: readonly number[] = [],
  accents?: readonly number[],
): BassPattern {
  return {
    shuffle: false,
    steps: Array.from({ length: STEP_COUNT }, (_, index) => {
      const midi = notes[index] ?? null
      const gated = midi !== null
      return {
        midi: midi ?? 36,
        gate: gated,
        accent: gated && (accents ? accents.includes(index) : index % 4 === 0),
        slide: gated && slides.includes(index),
      }
    }),
  }
}

function warmKit(
  lanes: Partial<Record<WarmVoice, string>>,
  accents = "",
): KitPattern<WarmVoice> {
  const pattern = emptyWarmPattern(true)
  for (const voice of WARM_VOICES) {
    const row = lanes[voice]
    if (row) pattern.lanes[voice] = lane(row)
  }
  pattern.accents = flags(accents)
  return pattern
}

function punchKit(
  lanes: Partial<Record<PunchVoice, string>>,
  accents = "",
): KitPattern<PunchVoice> {
  const pattern = emptyPunchPattern(true)
  for (const voice of PUNCH_VOICES) {
    const row = lanes[voice]
    if (row) pattern.lanes[voice] = lane(row)
  }
  pattern.accents = flags(accents)
  return pattern
}

function withTone(tone: BassTone, patch: Partial<BassTone>): BassTone {
  return {
    wave: patch.wave === "square" || patch.wave === "sawtooth" ? patch.wave : tone.wave,
    tune: patch.tune === undefined ? tone.tune : clampTune(patch.tune),
    cutoff: patch.cutoff === undefined ? tone.cutoff : clampUnit(patch.cutoff),
    resonance: patch.resonance === undefined ? tone.resonance : clampUnit(patch.resonance),
    envMod: patch.envMod === undefined ? tone.envMod : clampUnit(patch.envMod),
    decay: patch.decay === undefined ? tone.decay : clampUnit(patch.decay),
    accent: patch.accent === undefined ? tone.accent : clampUnit(patch.accent),
  }
}

function withVoice(setting: VoiceSetting, patch: Partial<VoiceSetting>): VoiceSetting {
  return {
    level: patch.level === undefined ? setting.level : clampUnit(patch.level),
    tune: patch.tune === undefined ? setting.tune : clampTune(patch.tune),
    decay: patch.decay === undefined ? setting.decay : clampUnit(patch.decay),
    mute: patch.mute === undefined ? setting.mute : patch.mute,
  }
}

function withStrip(stripState: Strip, patch: Partial<Strip>): Strip {
  return {
    level: patch.level === undefined ? stripState.level : clampUnit(patch.level),
    pan: patch.pan === undefined ? stripState.pan : clampPan(patch.pan),
    delay: patch.delay === undefined ? stripState.delay : clampUnit(patch.delay),
    on: patch.on === undefined ? stripState.on : patch.on,
  }
}

function cloneBassPattern(pattern: BassPattern): BassPattern {
  return { shuffle: pattern.shuffle, steps: pattern.steps.map((step) => ({ ...step })) }
}

function cloneWarmPattern(pattern: KitPattern<WarmVoice>): KitPattern<WarmVoice> {
  const lanes = {} as Record<WarmVoice, Hit[]>
  for (const voice of WARM_VOICES) lanes[voice] = pattern.lanes[voice].slice()
  return { shuffle: pattern.shuffle, accents: pattern.accents.slice(), lanes }
}

function clonePunchPattern(pattern: KitPattern<PunchVoice>): KitPattern<PunchVoice> {
  const lanes = {} as Record<PunchVoice, Hit[]>
  for (const voice of PUNCH_VOICES) lanes[voice] = pattern.lanes[voice].slice()
  return { shuffle: pattern.shuffle, accents: pattern.accents.slice(), lanes }
}

function cloneBassSteps(steps: readonly BassStep[], patchIndex: number, patch: Partial<BassStep>): BassStep[] {
  return steps.map((step, index) => {
    if (index !== patchIndex) return step
    return {
      midi: patch.midi === undefined ? step.midi : clampMidi(patch.midi),
      gate: patch.gate === undefined ? step.gate : patch.gate,
      accent: patch.accent === undefined ? step.accent : patch.accent,
      slide: patch.slide === undefined ? step.slide : patch.slide,
    }
  })
}

function updateBass(state: StudioState, line: BassId, pattern: BassPattern): StudioState {
  const machine = state[line]
  return {
    ...state,
    [line]: {
      ...machine,
      patterns: { ...machine.patterns, [machine.selected]: pattern },
    },
  }
}

function updateWarm(state: StudioState, pattern: KitPattern<WarmVoice>): StudioState {
  return {
    ...state,
    warm: {
      ...state.warm,
      patterns: { ...state.warm.patterns, [state.warm.selected]: pattern },
    },
  }
}

function updatePunch(state: StudioState, pattern: KitPattern<PunchVoice>): StudioState {
  return {
    ...state,
    punch: {
      ...state.punch,
      patterns: { ...state.punch.patterns, [state.punch.selected]: pattern },
    },
  }
}

function selectMachine(state: StudioState, machine: MachineId, pattern: PatternId): StudioState {
  switch (machine) {
    case "bassA":
      return { ...state, bassA: { ...state.bassA, selected: pattern } }
    case "bassB":
      return { ...state, bassB: { ...state.bassB, selected: pattern } }
    case "warm":
      return { ...state, warm: { ...state.warm, selected: pattern } }
    case "punch":
      return { ...state, punch: { ...state.punch, selected: pattern } }
    default:
      return assertNever(machine)
  }
}

function writeSongPattern(state: StudioState, machine: MachineId, pattern: PatternId): StudioState {
  const song = state.song.slice()
  const bar = song[state.songIndex]
  if (!bar) return state
  switch (machine) {
    case "bassA":
      song[state.songIndex] = { ...bar, bassA: { ...bar.bassA, pattern } }
      break
    case "bassB":
      song[state.songIndex] = { ...bar, bassB: { ...bar.bassB, pattern } }
      break
    case "warm":
      song[state.songIndex] = { ...bar, warm: { ...bar.warm, pattern } }
      break
    case "punch":
      song[state.songIndex] = { ...bar, punch: { ...bar.punch, pattern } }
      break
    default:
      return assertNever(machine)
  }
  return { ...state, song }
}

function writeSongEnabled(state: StudioState, machine: MachineId, enabled: boolean): StudioState {
  const song = state.song.slice()
  const bar = song[state.songIndex]
  if (!bar) return state
  switch (machine) {
    case "bassA":
      song[state.songIndex] = { ...bar, bassA: { ...bar.bassA, enabled } }
      break
    case "bassB":
      song[state.songIndex] = { ...bar, bassB: { ...bar.bassB, enabled } }
      break
    case "warm":
      song[state.songIndex] = { ...bar, warm: { ...bar.warm, enabled } }
      break
    case "punch":
      song[state.songIndex] = { ...bar, punch: { ...bar.punch, enabled } }
      break
    default:
      return assertNever(machine)
  }
  return { ...state, song }
}

function setMachineEnabled(state: StudioState, machine: MachineId, enabled: boolean): StudioState {
  switch (machine) {
    case "bassA":
      return { ...state, bassA: { ...state.bassA, enabled } }
    case "bassB":
      return { ...state, bassB: { ...state.bassB, enabled } }
    case "warm":
      return { ...state, warm: { ...state.warm, enabled } }
    case "punch":
      return { ...state, punch: { ...state.punch, enabled } }
    default:
      return assertNever(machine)
  }
}

function syncSelection(state: StudioState, songIndex: number): StudioState {
  const bar = state.song[songIndex]
  if (!bar) return { ...state, songIndex }
  return {
    ...state,
    songIndex,
    bassA: { ...state.bassA, selected: bar.bassA.pattern },
    bassB: { ...state.bassB, selected: bar.bassB.pattern },
    warm: { ...state.warm, selected: bar.warm.pattern },
    punch: { ...state.punch, selected: bar.punch.pattern },
  }
}

function nextPattern(id: PatternId): PatternId | null {
  const index = PATTERN_IDS.indexOf(id)
  return PATTERN_IDS[index + 1] ?? null
}

function cycleLane<V extends string>(pattern: KitPattern<V>, voice: V, step: number): KitPattern<V> {
  const row = pattern.lanes[voice].slice()
  const current = row[step] ?? "off"
  row[step] = nextHit(current)
  return { ...pattern, lanes: { ...pattern.lanes, [voice]: row } }
}

export function kitHits<V extends string>(
  pattern: KitPattern<V>,
  voices: readonly V[],
  mutes: Record<V, boolean>,
  step: number,
): { voice: V; hit: Exclude<Hit, "off">; accent: boolean }[] {
  const accent = pattern.accents[step] ?? false
  const open = voices.includes("openHat" as V) ? pattern.lanes["openHat" as V]?.[step] ?? "off" : "off"
  const hits: { voice: V; hit: Exclude<Hit, "off">; accent: boolean }[] = []
  for (const voice of voices) {
    if (mutes[voice]) continue
    let hit = pattern.lanes[voice]?.[step] ?? "off"
    if (voice === ("hat" as V) && open !== "off") hit = "off"
    if (hit === "off") continue
    hits.push({ voice, hit, accent })
  }
  return hits
}

export function bassEvent(step: BassStep, previous: BassStep | null): BassEvent {
  const glide = Boolean(previous?.gate && previous.slide)
  if (!step.gate && !glide) return { kind: "silent" }
  return {
    kind: "note",
    midi: clampMidi(step.midi),
    accent: step.gate && step.accent && !glide,
    glide,
  }
}

export type PlayingBass = {
  enabled: boolean
  patternId: PatternId
  pattern: BassPattern
  tone: BassTone
}

export type PlayingKit<V extends string> = {
  enabled: boolean
  patternId: PatternId
  pattern: KitPattern<V>
  voices: Record<V, VoiceSetting>
}

export type Playback = {
  bassA: PlayingBass
  bassB: PlayingBass
  warm: PlayingKit<WarmVoice>
  punch: PlayingKit<PunchVoice>
  filter: FilterState
  delay: DelayState
}

function playingBass(machine: BassMachine, slotState: BassSlot | null): PlayingBass {
  if (!slotState) {
    return {
      enabled: machine.enabled,
      patternId: machine.selected,
      pattern: machine.patterns[machine.selected],
      tone: machine.tone,
    }
  }
  return {
    enabled: slotState.enabled,
    patternId: slotState.pattern,
    pattern: machine.patterns[slotState.pattern],
    tone: slotState.tone ?? machine.tone,
  }
}

export function playbackAt(state: StudioState, bar: number): Playback {
  const songBar = state.mode === "song" ? state.song[clampIndex(bar, SONG_LENGTH)] ?? null : null
  return {
    bassA: playingBass(state.bassA, songBar?.bassA ?? null),
    bassB: playingBass(state.bassB, songBar?.bassB ?? null),
    warm: {
      enabled: songBar ? songBar.warm.enabled : state.warm.enabled,
      patternId: songBar ? songBar.warm.pattern : state.warm.selected,
      pattern: state.warm.patterns[songBar ? songBar.warm.pattern : state.warm.selected],
      voices: state.warm.voices,
    },
    punch: {
      enabled: songBar ? songBar.punch.enabled : state.punch.enabled,
      patternId: songBar ? songBar.punch.pattern : state.punch.selected,
      pattern: state.punch.patterns[songBar ? songBar.punch.pattern : state.punch.selected],
      voices: state.punch.voices,
    },
    filter: state.filter,
    delay: state.delay,
  }
}

export function effectiveBassTone(state: StudioState, line: BassId): BassTone {
  if (state.mode === "pattern") return state[line].tone
  return state.song[state.songIndex]?.[line].tone ?? state[line].tone
}

export function machineEnabled(state: StudioState, machine: MachineId): boolean {
  if (state.mode === "pattern") return state[machine].enabled
  return state.song[state.songIndex]?.[machine].enabled ?? false
}

/** Tracks a groove preset must set. Add a new track here and on StudioState. */
export const PRESET_TRACKS = ["bassA", "bassB", "warm", "punch", "stack", "drone", "growl", "guitar"] as const
export type PresetTrack = (typeof PRESET_TRACKS)[number]

export function coveredTracks(state: StudioState): PresetTrack[] {
  const present: Record<PresetTrack, unknown> = {
    bassA: state.bassA,
    bassB: state.bassB,
    warm: state.warm,
    punch: state.punch,
    stack: state.stack,
    drone: state.drone,
    growl: state.growl,
    guitar: state.guitar,
  }
  return PRESET_TRACKS.filter((track) => present[track] != null)
}

function stackLine(
  preset: string,
  patch: Partial<StackTone>,
  notes: readonly (number | null)[],
  slides: readonly number[] = [],
  accents: readonly number[] = [],
): StackState {
  return {
    enabled: true,
    preset,
    tone: withStackTone(defaultStack().tone, patch),
    steps: bassLine(notes, slides, accents).steps,
  }
}

function guitarLine(
  patch: Partial<GuitarTone>,
  notes: readonly (number | null)[],
  slides: readonly number[] = [],
  accents: readonly number[] = [],
  enabled = true,
): GuitarState {
  return {
    enabled,
    tone: withGuitarTone(defaultGuitar().tone, patch),
    steps: bassLine(notes, slides, accents).steps,
  }
}

function growlLine(
  patch: Partial<GrowlTone>,
  notes: readonly (number | null)[],
  slides: readonly number[] = [],
  accents: readonly number[] = [],
  enabled = true,
): GrowlState {
  return {
    enabled,
    tone: withGrowlTone(defaultGrowl().tone, patch),
    steps: bassLine(notes, slides, accents).steps,
  }
}

function droneBed(
  preset: DronePresetId,
  home: readonly number[],
  enabled: boolean,
  width: number,
  drift = false,
): DroneState {
  const levels = home.map((value) => clamp(Math.round(value), 0, 100))
  return { enabled, levels: [...levels], home: [...levels], width, drift, phase: 0, preset }
}

function shell(partial: {
  bpm: number
  shuffle: number
  bassA: { tone: BassTone; line: BassPattern; enabled: boolean }
  bassB: { tone: BassTone; line: BassPattern; enabled: boolean }
  warm: { main: KitPattern<WarmVoice>; alt?: KitPattern<WarmVoice>; enabled: boolean }
  punch: { main: KitPattern<PunchVoice>; alt?: KitPattern<PunchVoice>; enabled: boolean }
  stack: StackState
  drone: DroneState
  growl: GrowlState
  guitar: GuitarState
  song: SongBar[]
  loopBars: number
  bassBDelay?: number
}): StudioState {
  return {
    version: 2,
    bpm: partial.bpm,
    shuffle: partial.shuffle,
    mode: "pattern",
    loopStart: 0,
    loopBars: partial.loopBars,
    songIndex: 0,
    bassA: {
      patterns: bassPatterns({ A1: partial.bassA.line }),
      tone: partial.bassA.tone,
      selected: "A1",
      enabled: partial.bassA.enabled,
    },
    bassB: {
      patterns: bassPatterns({ A1: partial.bassB.line }),
      tone: partial.bassB.tone,
      selected: "A1",
      enabled: partial.bassB.enabled,
    },
    warm: {
      patterns: warmPatterns({ A1: partial.warm.main, A2: partial.warm.alt }),
      voices: voiceSettings(WARM_VOICES),
      selected: "A1",
      enabled: partial.warm.enabled,
    },
    punch: {
      patterns: punchPatterns({ A1: partial.punch.main, A2: partial.punch.alt }),
      voices: voiceSettings(PUNCH_VOICES),
      selected: "A1",
      enabled: partial.punch.enabled,
    },
    mixer: {
      bassA: strip(76),
      bassB: strip(68, partial.bassBDelay ?? 0),
      warm: strip(84),
      punch: strip(70),
      master: 78,
    },
    delay: { steps: 3, feedback: 42 },
    distortion: { amount: 34, shape: 28, bassA: false, bassB: false, warm: false, punch: false },
    compressor: { amount: 28, threshold: 58 },
    filter: defaultFilter(),
    song: songBars(partial.song),
    keyboardOctave: 3,
    stack: partial.stack,
    drone: partial.drone,
    growl: partial.growl,
    guitar: partial.guitar,
  }
}

/** Four-on-the-floor with the old minor bass line, split across the two kits. */
export function createTechno(): StudioState {
  const bassA = bassLine([45, null, 48, null, 52, null, 45, null, 48, null, 52, null, 45, null, 48, null])
  const bassB = bassLine([null, null, null, null, 57, null, null, 60, null, null, null, null, 64, null, 60, 57], [14])
  const warm = warmKit({
    kick: "x...x...x...x...",
    snare: "....o.......o...",
    cowbell: "...x.......x....",
  })
  const punch = punchKit(
    {
      clap: "....x.......x...",
      hat: "..x...x...x...x.",
      openHat: "..............x.",
    },
    "....x.......x...",
  )
  const punchFill = punchKit({
    clap: "....x.......x...",
    snare: "............xxxx",
    hat: "..x...x...x.....",
    openHat: "..............x.",
  })
  const toneA = ROUND_BASS
  const toneB = ACID_BASS
  const drums = {
    bassA: bassSlot("A1", false),
    bassB: bassSlot("A1", false),
    warm: slot("A1", true),
    punch: slot("A1", true),
  }
  const both = {
    bassA: bassSlot("A1", true),
    bassB: bassSlot("A1", true),
    warm: slot("A1", true),
    punch: slot("A1", true),
  }
  return shell({
    bpm: 132,
    shuffle: 0,
    bassA: { tone: toneA, line: bassA, enabled: true },
    bassB: { tone: toneB, line: bassB, enabled: true },
    warm: { main: warm, enabled: true },
    punch: { main: punch, alt: punchFill, enabled: true },
    loopBars: 8,
    bassBDelay: 34,
    stack: stackLine(
      "techno-stab",
      { wave1: "saw", wave2: "square", cutoff: 58, decay: 16, sustain: 18, voices: 2, level: 52, filterEnv: 50 },
      [null, null, 60, null, null, null, 64, null, null, null, 60, null, null, null, 67, null],
      [],
      [2, 6, 10, 14],
    ),
    growl: growlLine(
      { sync: 70, growl: 82, cutoff: 26, drive: 40, level: 40 },
      [null, null, 64, null, null, 67, null, null, null, null, 64, null, null, 72, null, null],
      [],
      [2, 5, 13],
    ),
    guitar: guitarLine(
      { drive: 52, flange: 55, phase: 22, delay: 16, dive: 28, level: 36 },
      [null, 76, null, null, 79, null, null, 76, null, null, 84, null, null, 76, null, null],
      [],
      [1, 10],
    ),
    drone: droneBed("hum", [28, 10, 0, 0, 0, 0, 0, 0], false, 18),
    song: [
      drums,
      drums,
      { ...drums, bassA: bassSlot("A1", true) },
      { ...drums, bassA: bassSlot("A1", true) },
      { ...both, bassB: bassSlot("A1", true, { ...toneB, cutoff: 30 }) },
      { ...both, bassB: bassSlot("A1", true, { ...toneB, cutoff: 48 }) },
      { ...both, bassB: bassSlot("A1", true, { ...toneB, cutoff: 66 }) },
      { ...both, punch: slot("A2", true), bassB: bassSlot("A1", true, { ...toneB, cutoff: 54 }) },
    ],
  })
}

/** Driving hats and a 16th-note minor line, with a slower answer on the second bass. */
export function createTrance(): StudioState {
  const bassA = bassLine([69, 72, 76, 81, 69, 72, 76, 81, 69, 72, 76, 81, 69, 72, 76, 81])
  const bassB = bassLine([57, 57, 57, 57, 60, 60, 60, 64, 64, 64, 67, 67, 64, 60, 57, 57], [0, 1, 2, 4, 5, 6, 8, 9])
  const warm = warmKit({
    kick: "x...x...x...x...",
    snare: "....o.......o...",
    rim: "..x.......x.....",
  })
  const punch = punchKit(
    {
      hat: "xoxoxoxoxoxoxoxo",
      openHat: "......x.......x.",
      clap: "....x.......x...",
    },
    "x...x...x...x...",
  )
  const punchBreak = punchKit({
    hat: "xoxoxoxoxoxoxxxx",
    clap: "....x.......xxxx",
    snare: "............oooo",
  })
  const toneA: BassTone = { ...ACID_BASS, cutoff: 44, envMod: 64 }
  const toneB: BassTone = { ...ACID_BASS, wave: "square", cutoff: 28, resonance: 84, tune: 12 }
  const full = {
    bassA: bassSlot("A1", true),
    bassB: bassSlot("A1", true),
    warm: slot("A1", true),
    punch: slot("A1", true),
  }
  return shell({
    bpm: 138,
    shuffle: 0,
    bassA: { tone: toneA, line: bassA, enabled: true },
    bassB: { tone: toneB, line: bassB, enabled: true },
    warm: { main: warm, enabled: true },
    punch: { main: punch, alt: punchBreak, enabled: true },
    loopBars: 8,
    bassBDelay: 48,
    stack: stackLine(
      "trance-pad",
      { wave1: "saw", wave2: "triangle", cutoff: 64, attack: 28, sustain: 72, release: 50, voices: 6, drift: 26, level: 46, filterEnv: 42 },
      [76, null, null, null, 79, null, null, null, 84, null, null, null, 76, null, null, null],
      [0, 4, 8],
    ),
    growl: growlLine(
      { sync: 48, growl: 64, cutoff: 42, decay: 48, level: 34 },
      [76, null, null, null, 79, null, null, null, 72, null, null, null, 76, null, null, null],
      [0, 4, 8],
    ),
    guitar: guitarLine(
      { drive: 40, flange: 36, phase: 72, delay: 64, dive: 12, decay: 58, level: 32 },
      [88, null, null, null, 91, null, null, null, 84, null, null, null, 88, null, null, null],
      [0, 4],
    ),
    drone: droneBed("space", [0, 4, 8, 14, 20, 26, 16, 6], false, 72),
    song: [
      { ...full, bassB: bassSlot("A1", false), bassA: bassSlot("A1", true, { ...toneA, cutoff: 28 }) },
      { ...full, bassB: bassSlot("A1", false), bassA: bassSlot("A1", true, { ...toneA, cutoff: 36 }) },
      { ...full, bassA: bassSlot("A1", true, { ...toneA, cutoff: 48 }) },
      { ...full, bassA: bassSlot("A1", true, { ...toneA, cutoff: 62 }) },
      full,
      full,
      full,
      { ...full, punch: slot("A2", true), bassA: bassSlot("A1", true, { ...toneA, cutoff: 70 }) },
    ],
  })
}

const DRIVEN_BASS: BassTone = {
  wave: "square",
  tune: 0,
  cutoff: 26,
  resonance: 78,
  envMod: 62,
  decay: 22,
  accent: 90,
}

const COLD_STAB: BassTone = {
  wave: "square",
  tune: 0,
  cutoff: 60,
  resonance: 40,
  envMod: 10,
  decay: 14,
  accent: 34,
}

function industrial(state: StudioState, drive: number): StudioState {
  return {
    ...state,
    distortion: { amount: drive, shape: 44, bassA: true, bassB: false, warm: false, punch: true },
    warm: {
      ...state.warm,
      voices: {
        ...state.warm.voices,
        kick: { ...state.warm.voices.kick, level: 96, decay: 70 },
      },
    },
    punch: {
      ...state.punch,
      voices: {
        ...state.punch.voices,
        hat: { ...state.punch.voices.hat, level: 36, decay: 34 },
        snare: { ...state.punch.voices.snare, level: 80, decay: 40 },
        clap: { ...state.punch.voices.clap, level: 58 },
      },
    },
  }
}

/** Sequenced minor bass, four-on-the-floor kick, and short square stabs at 124. */
export function createBody(): StudioState {
  const bassA = bassLine(
    [45, null, 45, 48, 45, null, 45, 52, null, 45, 48, null, 45, 43, 45, 48],
    [3, 13],
    [0, 4, 6, 12],
  )
  const bassB = bassLine([null, null, 72, null, null, null, 70, null, null, 72, null, null, null, null, 75, null], [], [2, 9, 14])
  const warm = warmKit({ kick: "x...x...x...x...", lowTom: "............x..." })
  const punch = punchKit(
    { snare: "....x.......x...", clap: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", rim: "..x.......x....." },
    "x...x...x...x...",
  )
  const punchFill = punchKit({
    snare: "....x.......xxxx",
    clap: "....x.......x...",
    hat: "x.x.x.x.x.x.....",
    rim: "..x.......x.....",
  })
  const drums = {
    bassA: bassSlot("A1", false),
    bassB: bassSlot("A1", false),
    warm: slot("A1", true),
    punch: slot("A1", true),
  }
  const low = { ...drums, bassA: bassSlot("A1", true) }
  const full = {
    bassA: bassSlot("A1", true),
    bassB: bassSlot("A1", true),
    warm: slot("A1", true),
    punch: slot("A1", true),
  }
  return industrial(
    shell({
      bpm: 124,
      shuffle: 0,
      bassA: { tone: DRIVEN_BASS, line: bassA, enabled: true },
      bassB: { tone: COLD_STAB, line: bassB, enabled: true },
      warm: { main: warm, enabled: true },
      punch: { main: punch, alt: punchFill, enabled: true },
      loopBars: 8,
      bassBDelay: 18,
      stack: stackLine(
        "body-sync",
        { wave1: "square", wave2: "saw", sync: 74, xmod: 20, cutoff: 34, resonance: 48, decay: 16, sustain: 28, voices: 1, level: 62, filterEnv: 66, pitchEnv: 22 },
        [57, null, 57, 60, 57, null, 57, 64, null, 57, 60, null, 57, 55, 57, 60],
        [3, 13],
        [0, 4, 6, 12],
      ),
      growl: growlLine(
        { sync: 84, growl: 88, cutoff: 22, resonance: 80, drive: 62, level: 58 },
        [52, null, 52, 55, null, null, 48, null, 52, null, 55, null, 52, 50, null, 48],
        [2, 13],
        [0, 6, 12],
      ),
      guitar: guitarLine(
        { drive: 74, flange: 70, phase: 46, delay: 24, dive: 82, level: 50 },
        [64, null, 64, 67, null, 60, null, null, 64, 67, null, 72, null, 64, 60, null],
        [2],
        [0, 8, 11],
      ),
      drone: droneBed("hum", [70, 46, 18, 6, 0, 0, 0, 0], true, 14),
      song: [drums, drums, low, low, full, full, full, { ...full, punch: slot("A2", true) }],
    }),
    58,
  )
}

/** Slower kicked march at 112, with a dark sliding bass and two stabs a bar. */
export function createMarch(): StudioState {
  const bassA = bassLine(
    [40, null, null, 40, null, null, 43, null, 40, null, 40, 38, 40, null, null, 43],
    [3, 11],
    [0, 6, 12],
  )
  const bassB = bassLine(
    [null, null, null, null, 76, null, null, null, null, null, null, null, 76, null, 74, null],
    [],
    [4, 12],
  )
  const warm = warmKit({ kick: "x...x...x...x...", lowTom: "......x.......x." })
  const punch = punchKit(
    { snare: "....x.......x...", hat: "x...x...x...x...", rim: "......x.......x." },
    "....x.......x...",
  )
  const bed = {
    bassA: bassSlot("A1", true),
    bassB: bassSlot("A1", false),
    warm: slot("A1", true),
    punch: slot("A1", true),
  }
  const stabbed = { ...bed, bassB: bassSlot("A1", true) }
  return industrial(
    shell({
      bpm: 112,
      shuffle: 0,
      bassA: { tone: { ...DRIVEN_BASS, cutoff: 20, decay: 36, resonance: 84 }, line: bassA, enabled: true },
      bassB: { tone: { ...COLD_STAB, cutoff: 70, decay: 12 }, line: bassB, enabled: true },
      warm: { main: warm, enabled: true },
      punch: { main: punch, enabled: true },
      loopBars: 8,
      bassBDelay: 10,
      stack: stackLine(
        "march-horn",
        { wave1: "saw", wave2: "square", cutoff: 40, attack: 18, sustain: 74, voices: 4, drift: 8, level: 54, filterEnv: 40 },
        [52, null, null, null, null, null, 55, null, 52, null, null, null, null, null, 59, null],
        [],
        [0, 6, 14],
      ),
      growl: growlLine(
        { sync: 76, growl: 70, cutoff: 18, decay: 40, drive: 54, level: 50 },
        [40, null, null, null, null, null, 43, null, null, null, null, null, 40, null, null, 47],
        [6],
        [0, 6, 15],
      ),
      guitar: guitarLine(
        { drive: 48, flange: 28, phase: 16, delay: 20, dive: 54, decay: 62, level: 42 },
        [52, null, null, null, null, null, 55, null, null, null, null, null, 52, null, 48, null],
        [],
        [0, 6],
      ),
      drone: droneBed("hum", [78, 34, 10, 0, 0, 0, 0, 0], true, 8),
      song: [
        { ...bed, bassA: bassSlot("A1", false) },
        { ...bed, bassA: bassSlot("A1", false) },
        bed,
        bed,
        stabbed,
        stabbed,
        stabbed,
        stabbed,
      ],
    }),
    64,
  )
}

/** Faster 16th-note bass and alternating hats at 136. */
export function createWire(): StudioState {
  const bassA = bassLine(
    [45, 48, 45, 48, 45, 52, 45, 48, 45, 48, 45, 43, 45, 48, 45, 52],
    [6, 11],
    [0, 4, 8, 12],
  )
  const bassB = bassLine([null, 67, null, null, null, 67, null, 70, null, null, 67, null, null, 72, null, null], [], [1, 5, 10, 13])
  const warm = warmKit({ kick: "x...x...x...x..." })
  const punch = punchKit(
    { snare: "....x.......x...", clap: "....x.......x...", hat: "xoxoxoxoxoxoxoxo" },
    "x...x...x...x...",
  )
  const full = {
    bassA: bassSlot("A1", true),
    bassB: bassSlot("A1", true),
    warm: slot("A1", true),
    punch: slot("A1", true),
  }
  return industrial(
    shell({
      bpm: 136,
      shuffle: 0,
      bassA: { tone: { ...DRIVEN_BASS, wave: "sawtooth", cutoff: 34, envMod: 74, decay: 18 }, line: bassA, enabled: true },
      bassB: { tone: COLD_STAB, line: bassB, enabled: true },
      warm: { main: warm, enabled: true },
      punch: { main: punch, enabled: true },
      loopBars: 4,
      bassBDelay: 16,
      stack: stackLine(
        "wire-sync",
        { wave1: "saw", wave2: "saw", detune: 12, mix: 52, sync: 82, xmod: 26, cutoff: 48, resonance: 36, decay: 12, sustain: 52, voices: 1, level: 58, filterEnv: 62, pitchEnv: 18 },
        [57, 60, 57, 60, 57, 64, 57, 60, 57, 60, 57, 55, 57, 60, 57, 64],
        [6, 11],
        [0, 4, 8, 12],
      ),
      growl: growlLine(
        { sync: 90, growl: 86, cutoff: 34, resonance: 64, drive: 58, decay: 16, level: 52 },
        [57, 60, 57, 64, 57, 60, 55, 57, 60, 64, 67, 64, 60, 57, 55, 52],
        [6, 11],
        [0, 4, 8, 12],
      ),
      guitar: guitarLine(
        { drive: 68, flange: 90, phase: 58, delay: 38, dive: 66, decay: 16, level: 46 },
        [76, 79, 76, 83, 76, 79, 74, 76, 79, 83, 86, 83, 79, 76, 74, 71],
        [3, 10],
        [0, 4, 8, 12],
      ),
      drone: droneBed("aurora", [8, 6, 4, 12, 22, 32, 18, 8], true, 64, true),
      song: [full, full, full, { ...full, bassB: bassSlot("A1", false) }],
    }),
    50,
  )
}

export const PRESET_IDS = ["techno", "trance", "body", "march", "wire"] as const
export type PresetId = (typeof PRESET_IDS)[number]

export const PRESETS: Record<PresetId, { label: string; create: () => StudioState }> = {
  techno: { label: "Techno", create: createTechno },
  trance: { label: "Trance", create: createTrance },
  body: { label: "Body", create: createBody },
  march: { label: "March", create: createMarch },
  wire: { label: "Wire", create: createWire },
}

export function createBlank(): StudioState {
  const silent = createTechno()
  return {
    ...silent,
    bpm: 120,
    shuffle: 0,
    loopBars: 4,
    bassA: {
      ...silent.bassA,
      patterns: bassPatterns({}),
      tone: ROUND_BASS,
      enabled: true,
    },
    bassB: {
      ...silent.bassB,
      patterns: bassPatterns({}),
      tone: ACID_BASS,
      enabled: false,
    },
    warm: { ...silent.warm, patterns: warmPatterns({}), enabled: true },
    punch: { ...silent.punch, patterns: punchPatterns({}), enabled: false },
    song: songBars([
      {
        bassA: bassSlot("A1", true),
        bassB: bassSlot("A1", false),
        warm: slot("A1", true),
        punch: slot("A1", false),
      },
    ]),
    mixer: { ...silent.mixer, bassB: strip(68, 0) },
  }
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case "bpm":
      return { ...state, bpm: clampBpm(action.bpm) }
    case "shuffle":
      return { ...state, shuffle: clampSwing(action.shuffle) }
    case "mode":
      return action.mode === state.mode ? state : { ...state, mode: action.mode }
    case "loop-start": {
      const loop = clampLoop(action.bar, state.loopBars)
      return { ...state, ...loop }
    }
    case "loop-bars": {
      const loop = clampLoop(state.loopStart, action.bars)
      return { ...state, ...loop }
    }
    case "select-bar":
      return syncSelection(state, clampIndex(action.bar, SONG_LENGTH))
    case "select-pattern": {
      const selected = selectMachine(state, action.machine, action.pattern)
      if (state.mode === "pattern") return selected
      return writeSongPattern(selected, action.machine, action.pattern)
    }
    case "machine-enabled":
      if (state.mode === "song") return writeSongEnabled(state, action.machine, action.enabled)
      return setMachineEnabled(state, action.machine, action.enabled)
    case "bass-step": {
      if (action.step < 0 || action.step >= STEP_COUNT) return state
      const machine = state[action.line]
      const current = machine.patterns[machine.selected]
      return updateBass(state, action.line, {
        ...current,
        steps: cloneBassSteps(current.steps, action.step, action.patch),
      })
    }
    case "bass-tone": {
      if (state.mode === "pattern") {
        const machine = state[action.line]
        return { ...state, [action.line]: { ...machine, tone: withTone(machine.tone, action.patch) } }
      }
      const song = state.song.slice()
      const bar = song[state.songIndex]
      if (!bar) return state
      const slotState = bar[action.line]
      const tone = withTone(slotState.tone ?? state[action.line].tone, action.patch)
      song[state.songIndex] = { ...bar, [action.line]: { ...slotState, tone } }
      return { ...state, song }
    }
    case "clear-bass-tone": {
      if (state.mode !== "song") return state
      const song = state.song.slice()
      const bar = song[state.songIndex]
      if (!bar) return state
      song[state.songIndex] = { ...bar, [action.line]: { ...bar[action.line], tone: null } }
      return { ...state, song }
    }
    case "bass-shuffle": {
      const machine = state[action.line]
      const current = machine.patterns[machine.selected]
      return updateBass(state, action.line, { ...current, shuffle: action.shuffle })
    }
    case "cycle-warm": {
      if (action.step < 0 || action.step >= STEP_COUNT) return state
      const current = state.warm.patterns[state.warm.selected]
      return updateWarm(state, cycleLane(current, action.voice, action.step))
    }
    case "cycle-punch": {
      if (action.step < 0 || action.step >= STEP_COUNT) return state
      const current = state.punch.patterns[state.punch.selected]
      return updatePunch(state, cycleLane(current, action.voice, action.step))
    }
    case "toggle-accent": {
      if (action.step < 0 || action.step >= STEP_COUNT) return state
      if (action.kit === "warm") {
        const current = state.warm.patterns[state.warm.selected]
        const accents = current.accents.slice()
        accents[action.step] = !accents[action.step]
        return updateWarm(state, { ...current, accents })
      }
      const current = state.punch.patterns[state.punch.selected]
      const accents = current.accents.slice()
      accents[action.step] = !accents[action.step]
      return updatePunch(state, { ...current, accents })
    }
    case "kit-shuffle":
      if (action.kit === "warm") {
        const current = state.warm.patterns[state.warm.selected]
        return updateWarm(state, { ...current, shuffle: action.shuffle })
      }
      return updatePunch(state, { ...state.punch.patterns[state.punch.selected], shuffle: action.shuffle })
    case "voice-warm":
      return {
        ...state,
        warm: {
          ...state.warm,
          voices: {
            ...state.warm.voices,
            [action.voice]: withVoice(state.warm.voices[action.voice], action.patch),
          },
        },
      }
    case "voice-punch":
      return {
        ...state,
        punch: {
          ...state.punch,
          voices: {
            ...state.punch.voices,
            [action.voice]: withVoice(state.punch.voices[action.voice], action.patch),
          },
        },
      }
    case "clear-pattern": {
      switch (action.machine) {
        case "bassA":
        case "bassB": {
          const current = state[action.machine].patterns[state[action.machine].selected]
          return updateBass(state, action.machine, emptyBassPattern(current.shuffle))
        }
        case "warm":
          return updateWarm(state, emptyWarmPattern(state.warm.patterns[state.warm.selected].shuffle))
        case "punch":
          return updatePunch(state, emptyPunchPattern(state.punch.patterns[state.punch.selected].shuffle))
        default:
          return assertNever(action.machine)
      }
    }
    case "duplicate-pattern": {
      const source = state[action.machine].selected
      const target = nextPattern(source)
      if (!target) return state
      switch (action.machine) {
        case "bassA":
        case "bassB": {
          const copy = cloneBassPattern(state[action.machine].patterns[source])
          const copied: StudioState = {
            ...state,
            [action.machine]: {
              ...state[action.machine],
              patterns: { ...state[action.machine].patterns, [target]: copy },
            },
          }
          return studioReducer(copied, { type: "select-pattern", machine: action.machine, pattern: target })
        }
        case "warm": {
          const copied: StudioState = {
            ...state,
            warm: {
              ...state.warm,
              patterns: { ...state.warm.patterns, [target]: cloneWarmPattern(state.warm.patterns[source]) },
            },
          }
          return studioReducer(copied, { type: "select-pattern", machine: "warm", pattern: target })
        }
        case "punch": {
          const copied: StudioState = {
            ...state,
            punch: {
              ...state.punch,
              patterns: { ...state.punch.patterns, [target]: clonePunchPattern(state.punch.patterns[source]) },
            },
          }
          return studioReducer(copied, { type: "select-pattern", machine: "punch", pattern: target })
        }
        default:
          return assertNever(action.machine)
      }
    }
    case "paste-bass":
      return updateBass(state, action.line, cloneBassPattern(action.pattern))
    case "paste-warm":
      return updateWarm(state, cloneWarmPattern(action.pattern))
    case "paste-punch":
      return updatePunch(state, clonePunchPattern(action.pattern))
    case "random-pattern":
      return randomPattern(state, action.track)
    case "keyboard-octave":
      return { ...state, keyboardOctave: clampOctave(action.octave, state.keyboardOctave) }
    case "strip":
      return {
        ...state,
        mixer: { ...state.mixer, [action.channel]: withStrip(state.mixer[action.channel], action.patch) },
      }
    case "master":
      return { ...state, mixer: { ...state.mixer, master: clampUnit(action.level) } }
    case "delay":
      return {
        ...state,
        delay: {
          steps:
            action.patch.steps === undefined
              ? state.delay.steps
              : clamp(Math.round(action.patch.steps), 1, STEP_COUNT),
          feedback:
            action.patch.feedback === undefined ? state.delay.feedback : clampUnit(action.patch.feedback),
        },
      }
    case "distortion":
      return {
        ...state,
        distortion: {
          amount: action.patch.amount === undefined ? state.distortion.amount : clampUnit(action.patch.amount),
          shape: action.patch.shape === undefined ? state.distortion.shape : clampUnit(action.patch.shape),
          bassA: action.patch.bassA === undefined ? state.distortion.bassA : action.patch.bassA,
          bassB: action.patch.bassB === undefined ? state.distortion.bassB : action.patch.bassB,
          warm: action.patch.warm === undefined ? state.distortion.warm : action.patch.warm,
          punch: action.patch.punch === undefined ? state.distortion.punch : action.patch.punch,
        },
      }
    case "compressor":
      return {
        ...state,
        compressor: {
          amount:
            action.patch.amount === undefined ? state.compressor.amount : clampUnit(action.patch.amount),
          threshold:
            action.patch.threshold === undefined
              ? state.compressor.threshold
              : clampUnit(action.patch.threshold),
        },
      }
    case "filter":
      return {
        ...state,
        filter: {
          ...state.filter,
          target: action.patch.target ?? state.filter.target,
          mode: action.patch.mode ?? state.filter.mode,
          frequency:
            action.patch.frequency === undefined ? state.filter.frequency : clampUnit(action.patch.frequency),
          resonance:
            action.patch.resonance === undefined ? state.filter.resonance : clampUnit(action.patch.resonance),
          amount: action.patch.amount === undefined ? state.filter.amount : clampUnit(action.patch.amount),
          decay: action.patch.decay === undefined ? state.filter.decay : clampUnit(action.patch.decay),
        },
      }
    case "filter-step": {
      if (action.step < 0 || action.step >= STEP_COUNT) return state
      const steps = state.filter.steps.slice()
      steps[action.step] = nextHit(steps[action.step] ?? "off")
      return { ...state, filter: { ...state.filter, steps } }
    }
    case "filter-rhythm":
      return { ...state, filter: { ...state.filter, steps: rhythmSteps(action.rhythm) } }
    case "growl-enabled":
      return { ...state, growl: { ...state.growl, enabled: action.enabled } }
    case "growl-tone":
      return { ...state, growl: { ...state.growl, tone: withGrowlTone(state.growl.tone, action.patch) } }
    case "growl-step": {
      if (action.step < 0 || action.step >= STEP_COUNT) return state
      return {
        ...state,
        growl: { ...state.growl, steps: cloneBassSteps(state.growl.steps, action.step, action.patch) },
      }
    }
    case "guitar-enabled":
      return { ...state, guitar: { ...state.guitar, enabled: action.enabled } }
    case "guitar-tone":
      return { ...state, guitar: { ...state.guitar, tone: withGuitarTone(state.guitar.tone, action.patch) } }
    case "guitar-step": {
      if (action.step < 0 || action.step >= STEP_COUNT) return state
      return {
        ...state,
        guitar: { ...state.guitar, steps: cloneBassSteps(state.guitar.steps, action.step, action.patch) },
      }
    }
    case "stack-enabled":
      return { ...state, stack: { ...state.stack, enabled: action.enabled } }
    case "stack-tone":
      return { ...state, stack: { ...state.stack, tone: withStackTone(state.stack.tone, action.patch) } }
    case "stack-step": {
      if (action.step < 0 || action.step >= STEP_COUNT) return state
      return {
        ...state,
        stack: { ...state.stack, steps: cloneBassSteps(state.stack.steps, action.step, action.patch) },
      }
    }
    case "stack-preset": {
      const preset = stackPreset(action.id)
      return { ...state, stack: { ...state.stack, preset: preset.id, tone: { ...preset.tone } } }
    }
    case "stack-step-preset": {
      const preset = stepStackPreset(state.stack.preset, action.direction)
      return { ...state, stack: { ...state.stack, preset: preset.id, tone: { ...preset.tone } } }
    }
    case "drone-enabled":
      return { ...state, drone: { ...state.drone, enabled: action.enabled } }
    case "drone-width":
      return { ...state, drone: { ...state.drone, width: clamp(Math.round(action.width), 0, 100) } }
    case "drone-drift":
      return {
        ...state,
        drone: action.drift ? { ...state.drone, drift: true } : { ...advanceDrone({ ...state.drone, drift: false }) },
      }
    case "drone-preset":
      return { ...state, drone: droneFromPreset(action.id) }
    case "drone-band": {
      if (action.index < 0 || action.index >= state.drone.home.length) return state
      const value = clamp(Math.round(action.value), 0, 100)
      const home = state.drone.home.slice()
      const levels = state.drone.levels.slice()
      home[action.index] = value
      levels[action.index] = value
      return { ...state, drone: { ...state.drone, home, levels } }
    }
    case "drone-tick":
      return { ...state, drone: advanceDrone(state.drone) }
    case "replace":
      return action.state.version === 2 ? action.state : state
    default:
      return assertNever(action)
  }
}

export function gateMidis(pattern: BassPattern): (number | null)[] {
  return pattern.steps.map((step) => (step.gate ? step.midi : null))
}

export function isFilterRhythm(value: string): value is FilterRhythm {
  return (FILTER_RHYTHMS as readonly string[]).includes(value)
}

export function isFilterTarget(value: string): value is FilterTarget {
  return value === "off" || value === "bassA" || value === "bassB" || value === "warm" || value === "punch"
}

export function isFilterMode(value: string): value is FilterMode {
  return value === "lowpass" || value === "bandpass"
}

export function isBassWave(value: string): value is BassWave {
  return value === "sawtooth" || value === "square"
}
