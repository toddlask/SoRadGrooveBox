import { createBass, releaseBass, soundBass, stopBass, type BassNodes } from "@/lib/audio/bass"
import { releaseGrowl, soundGrowl, type GrowlNodes } from "@/lib/audio/growl-voice"
import { releaseGuitar, soundGuitar, type GuitarNodes } from "@/lib/audio/guitar-voice"
import { type StudioGraph } from "@/lib/audio/graph"
import { chokeGain, triggerVoice } from "@/lib/audio/voices"
import { setStackVoice, silenceStack, stackFrequency } from "@/lib/audio/stack-output"
import { bassCutoffHz, bassEvent, kitHits, playbackAt, type PlayingBass, type PlayingKit } from "@/lib/music/studio"
import { shuffleDelaySeconds, stepDurationSeconds } from "@/lib/music/timing"
import {
  PUNCH_VOICES,
  WARM_VOICES,
  type BassId,
  type BassStep,
  type KitId,
  type PunchVoice,
  type StudioState,
  type WarmVoice,
} from "@/lib/music/types"

const REST: BassStep = { midi: 36, gate: false, accent: false, slide: false }

export type ScheduleMemory = {
  prior: Record<BassId, BassStep | null>
  sequence: Partial<Record<BassId, BassNodes>>
  hats: Record<KitId, GainNode | null>
  stack: AudioWorkletNode | null
  stackPrior: BassStep | null
  growl: GrowlNodes | null
  growlPrior: BassStep | null
  guitar: GuitarNodes | null
  guitarPrior: BassStep | null
}

export function freshSchedule(): ScheduleMemory {
  return {
    prior: { bassA: null, bassB: null },
    sequence: {},
    hats: { warm: null, punch: null },
    stack: null,
    stackPrior: null,
    growl: null,
    growlPrior: null,
    guitar: null,
    guitarPrior: null,
  }
}

export function releaseSchedule(memory: ScheduleMemory, time: number): void {
  for (const voice of Object.values(memory.sequence)) {
    if (voice) releaseBass(voice, time)
  }
}

export function stopSchedule(memory: ScheduleMemory, time: number): void {
  for (const voice of Object.values(memory.sequence)) {
    if (voice) stopBass(voice, time)
  }
  chokeGain(memory.hats.warm, time)
  chokeGain(memory.hats.punch, time)
  silenceStack(memory.stack, time)
  if (memory.growl) releaseGrowl(memory.growl, time)
  if (memory.guitar) releaseGuitar(memory.guitar, time)
  memory.prior = { bassA: null, bassB: null }
  memory.sequence = {}
  memory.hats = { warm: null, punch: null }
  memory.stackPrior = null
  memory.growlPrior = null
  memory.guitarPrior = null
}

function eventTime(grid: number, state: StudioState, swings: boolean, step: number): number {
  if (!swings) return grid
  return grid + shuffleDelaySeconds(state.bpm, state.shuffle, step)
}

function sequenceVoice(
  ctx: BaseAudioContext,
  graph: StudioGraph,
  memory: ScheduleMemory,
  id: BassId,
): BassNodes {
  const existing = memory.sequence[id]
  if (existing) return existing
  const voice = createBass(ctx, graph.channels[id].bus)
  memory.sequence[id] = voice
  return voice
}

function scheduleBass(
  ctx: BaseAudioContext,
  graph: StudioGraph,
  memory: ScheduleMemory,
  id: BassId,
  playing: PlayingBass,
  state: StudioState,
  step: number,
  grid: number,
): void {
  const when = eventTime(grid, state, playing.pattern.shuffle, step)
  const current = playing.pattern.steps[step] ?? REST
  if (!playing.enabled) {
    memory.prior[id] = REST
    const voice = memory.sequence[id]
    if (voice) releaseBass(voice, when)
    return
  }
  const event = bassEvent(current, memory.prior[id])
  memory.prior[id] = current
  const voice = sequenceVoice(ctx, graph, memory, id)
  if (event.kind === "silent") {
    releaseBass(voice, when)
    return
  }
  const glide = Math.min(0.09, Math.max(0.02, stepDurationSeconds(state.bpm) * 0.55))
  soundBass(voice, when, event.midi, event.glide, event.accent, playing.tone, glide)
}

function scheduleKit<V extends WarmVoice | PunchVoice>(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  memory: ScheduleMemory,
  kit: KitId,
  voices: readonly V[],
  playing: PlayingKit<V>,
  state: StudioState,
  step: number,
  grid: number,
): void {
  const when = eventTime(grid, state, playing.pattern.shuffle, step)
  if (!playing.enabled) {
    chokeGain(memory.hats[kit], when)
    return
  }
  const mutes = {} as Record<V, boolean>
  for (const id of voices) mutes[id] = playing.voices[id].mute
  for (const hit of kitHits(playing.pattern, voices, mutes, step)) {
    if (hit.voice === "hat" || hit.voice === "openHat") chokeGain(memory.hats[kit], when)
    const node = triggerVoice(ctx, dest, noise, when, kit, hit.voice, hit.hit, hit.accent, playing.voices[hit.voice])
    if (node) memory.hats[kit] = node
  }
}

function scheduleFilter(graph: StudioGraph, state: StudioState, bar: number, step: number, grid: number): void {
  const play = playbackAt(state, bar)
  const target = play.filter.target
  if (target === "off") return
  const hit = play.filter.steps[step] ?? "off"
  if (hit === "off") return
  const swings =
    target === "bassA"
      ? play.bassA.pattern.shuffle
      : target === "bassB"
        ? play.bassB.pattern.shuffle
        : target === "warm"
          ? play.warm.pattern.shuffle
          : play.punch.pattern.shuffle
  const when = eventTime(grid, state, swings, step)
  const rest = Math.max(40, bassCutoffHz(play.filter.frequency))
  const open = Math.min(14000, rest * (1 + (play.filter.amount / 100) * (hit === "hard" ? 6 : 2.4)))
  const filter = graph.channels[target].filter
  filter.frequency.cancelScheduledValues(when)
  filter.frequency.setValueAtTime(Math.max(rest, open), when)
  if (open > rest + 1) filter.frequency.exponentialRampToValueAtTime(rest, when + 0.03 + (play.filter.decay / 100) * 0.32)
}

export function scheduleStep(
  ctx: BaseAudioContext,
  graph: StudioGraph,
  noise: AudioBuffer,
  state: StudioState,
  bar: number,
  step: number,
  grid: number,
  memory: ScheduleMemory,
): void {
  const play = playbackAt(state, bar)
  scheduleBass(ctx, graph, memory, "bassA", play.bassA, state, step, grid)
  scheduleBass(ctx, graph, memory, "bassB", play.bassB, state, step, grid)
  scheduleKit(ctx, graph.channels.warm.bus, noise, memory, "warm", WARM_VOICES, play.warm, state, step, grid)
  scheduleKit(ctx, graph.channels.punch.bus, noise, memory, "punch", PUNCH_VOICES, play.punch, state, step, grid)
  scheduleFilter(graph, state, bar, step, grid)
  scheduleStack(memory, state, step, grid)
  scheduleGrowl(memory, state, step, grid)
  scheduleGuitar(memory, state, step, grid)
}

function scheduleGuitar(memory: ScheduleMemory, state: StudioState, step: number, grid: number): void {
  const voice = memory.guitar
  if (!voice) return
  const current = state.guitar.steps[step] ?? REST
  if (!state.guitar.enabled) {
    releaseGuitar(voice, grid)
    memory.guitarPrior = null
    return
  }
  const event = bassEvent(current, memory.guitarPrior)
  memory.guitarPrior = current
  if (event.kind === "silent") {
    releaseGuitar(voice, grid)
    return
  }
  const glide = event.glide ? Math.min(0.09, stepDurationSeconds(state.bpm) * 0.55) : 0
  soundGuitar(voice, grid, event.midi, event.glide, event.accent, state.guitar.tone, glide)
}

function scheduleGrowl(memory: ScheduleMemory, state: StudioState, step: number, grid: number): void {
  const voice = memory.growl
  if (!voice) return
  const current = state.growl.steps[step] ?? REST
  if (!state.growl.enabled) {
    releaseGrowl(voice, grid)
    memory.growlPrior = null
    return
  }
  const event = bassEvent(current, memory.growlPrior)
  memory.growlPrior = current
  if (event.kind === "silent") {
    releaseGrowl(voice, grid)
    return
  }
  const glide = event.glide ? Math.min(0.09, stepDurationSeconds(state.bpm) * 0.55) : 0
  soundGrowl(voice, grid, event.midi, event.glide, event.accent, state.growl.tone, glide)
}

function scheduleStack(memory: ScheduleMemory, state: StudioState, step: number, grid: number): void {
  const node = memory.stack
  if (!node) return
  const current = state.stack.steps[step] ?? REST
  if (!state.stack.enabled) {
    silenceStack(node, grid)
    memory.stackPrior = null
    return
  }
  const event = bassEvent(current, memory.stackPrior)
  memory.stackPrior = current
  const glide = event.kind === "note" && event.glide ? Math.min(0.09, stepDurationSeconds(state.bpm) * 0.55) : 0
  node.parameters.get("accent")?.setValueAtTime(event.kind === "note" && event.accent ? 1 : 0, grid)
  const voices = state.stack.tone.voices
  for (let voice = 0; voice < 8; voice += 1) {
    if (event.kind === "silent" || voice >= voices) {
      setStackVoice(node, voice, 110, false, grid, 0)
      continue
    }
    const frequency = stackFrequency(event.midi, voice, voices, state.stack.tone.drift)
    setStackVoice(node, voice, frequency, true, grid, glide)
  }
}
