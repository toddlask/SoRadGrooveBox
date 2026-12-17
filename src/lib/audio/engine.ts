import { createBass, releaseBass, soundBass } from "@/lib/audio/bass"
import { createGrowl, releaseGrowl, soundGrowl, type GrowlNodes } from "@/lib/audio/growl-voice"
import { applyGuitar, createGuitar, releaseGuitar, soundGuitar, type GuitarNodes } from "@/lib/audio/guitar-voice"
import { type Channel, createStudioGraph, distortionCurve, type StudioGraph } from "@/lib/audio/graph"
import { applyDroneBed, createDroneBed, type DroneBed } from "@/lib/audio/drone-bed"
import { freshSchedule, scheduleStep, stopSchedule, type ScheduleMemory } from "@/lib/audio/schedule"
import { applyStackTone, createStackNode, setStackVoice, stackFrequency } from "@/lib/audio/stack-output"
import { createNoiseBuffer } from "@/lib/audio/voices"
import { bassCutoffHz, effectiveBassTone, nextSongBar } from "@/lib/music/studio"
import { stepDurationSeconds } from "@/lib/music/timing"
import { STEP_COUNT, type BassId, type MachineId, type StudioState } from "@/lib/music/types"

export type AudioStatus = "idle" | "suspended" | "running" | "closed"

type Hooks = {
  read: () => StudioState
  onStep: (step: number, bar: number) => void
  onStatus: (status: AudioStatus) => void
}

const LOOKAHEAD = 0.12
const TICK_MS = 25

export class GrooveEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private makeup: GainNode | null = null
  private compressor: DynamicsCompressorNode | null = null
  private analyser: AnalyserNode | null = null
  private delay: DelayNode | null = null
  private feedback: GainNode | null = null
  private noise: AudioBuffer | null = null
  private graph: StudioGraph | null = null
  private stackNode: AudioWorkletNode | null = null
  private droneBed: DroneBed | null = null
  private growl: GrowlNodes | null = null
  private guitar: GuitarNodes | null = null
  private stackNotes = new Map<number, number>()
  private channels: Partial<Record<MachineId, Channel>> = {}
  private memory: ScheduleMemory = freshSchedule()
  private live: Partial<Record<BassId, ReturnType<typeof createBass>>> = {}
  private liveOrder: number[] = []
  private focus: BassId = "bassA"
  private timer = 0
  private frame = 0
  private painting = false
  private playing = false
  private step = 0
  private bar = 0
  private nextTime = 0
  private shown = ""
  private filterStamp = ""
  private curveStamp = ""
  private upcoming: { step: number; bar: number; time: number }[] = []
  private meter: HTMLElement | null = null
  private readonly meterData = new Uint8Array(256)

  constructor(private readonly hooks: Hooks) {}

  isPlaying(): boolean {
    return this.playing
  }

  setMeter(node: HTMLElement | null): void {
    this.meter = node
  }

  setFocus(line: BassId): void {
    this.focus = line
  }

  async start(): Promise<void> {
    const ctx = await this.ensure()
    if (this.playing) return
    const state = this.hooks.read()
    this.playing = true
    this.step = 0
    this.bar = state.mode === "song" ? this.startBar(state) : 0
    this.nextTime = ctx.currentTime + 0.05
    this.shown = ""
    this.upcoming = []
    stopSchedule(this.memory, ctx.currentTime)
    this.pump()
    this.requestPaint()
  }

  stop(): void {
    this.playing = false
    window.clearTimeout(this.timer)
    this.upcoming = []
    this.shown = ""
    this.hooks.onStep(-1, this.bar)
    if (!this.ctx) return
    stopSchedule(this.memory, this.ctx.currentTime)
  }

  shutdown(): void {
    this.playing = false
    window.clearTimeout(this.timer)
    cancelAnimationFrame(this.frame)
    this.painting = false
    const ctx = this.ctx
    this.ctx = null
    this.master = null
    this.makeup = null
    this.compressor = null
    this.analyser = null
    this.delay = null
    this.feedback = null
    this.noise = null
    this.graph = null
    this.channels = {}
    this.memory = freshSchedule()
    this.live = {}
    this.liveOrder = []
    if (ctx && ctx.state !== "closed") void ctx.close()
  }

  async ensure(): Promise<AudioContext> {
    if (!this.ctx || this.ctx.state === "closed") await this.createContext()
    const ctx = this.ctx
    if (!ctx) throw new Error("Audio context unavailable")
    if (ctx.state !== "running") await ctx.resume()
    this.hooks.onStatus(ctx.state === "running" ? "running" : "suspended")
    if (ctx.state !== "running") throw new Error("Audio context did not start")
    this.sync()
    return ctx
  }

  guitarDown(midi: number): void {
    const state = this.hooks.read()
    if (!this.guitar || !this.ctx || (state.guitar.enabled && this.playing)) return
    soundGuitar(this.guitar, this.ctx.currentTime, midi, false, false, state.guitar.tone, 0)
    this.requestPaint()
  }

  guitarUp(): void {
    const state = this.hooks.read()
    if (!this.guitar || !this.ctx || (state.guitar.enabled && this.playing)) return
    releaseGuitar(this.guitar, this.ctx.currentTime)
  }

  growlDown(midi: number): void {
    const state = this.hooks.read()
    if (!this.growl || !this.ctx || (state.growl.enabled && this.playing)) return
    soundGrowl(this.growl, this.ctx.currentTime, midi, false, false, state.growl.tone, 0)
    this.requestPaint()
  }

  growlUp(): void {
    const state = this.hooks.read()
    if (!this.growl || !this.ctx || (state.growl.enabled && this.playing)) return
    releaseGrowl(this.growl, this.ctx.currentTime)
  }

  stackDown(midi: number): void {
    const state = this.hooks.read()
    if (!this.stackNode || !this.ctx || (state.stack.enabled && this.playing)) return
    const used = new Set(this.stackNotes.values())
    let voice = 0
    for (let index = 0; index < state.stack.tone.voices; index += 1) {
      if (!used.has(index)) {
        voice = index
        break
      }
    }
    this.stackNotes.set(midi, voice)
    setStackVoice(this.stackNode, voice, stackFrequency(midi, 0, 1, 0), true, this.ctx.currentTime, 0)
  }

  stackUp(midi: number): void {
    const voice = this.stackNotes.get(midi)
    this.stackNotes.delete(midi)
    if (voice === undefined || !this.stackNode || !this.ctx) return
    setStackVoice(this.stackNode, voice, 110, false, this.ctx.currentTime, 0)
  }

  keyDown(midi: number): void {
    if (!this.ctx) return
    this.liveOrder = this.liveOrder.filter((note) => note !== midi).concat(midi)
    this.playLive(midi, this.liveOrder.length > 1)
  }

  keyUp(midi: number): void {
    if (!this.ctx) return
    this.liveOrder = this.liveOrder.filter((note) => note !== midi)
    const previous = this.liveOrder[this.liveOrder.length - 1]
    if (previous === undefined) {
      const voice = this.live[this.focus]
      if (voice) releaseBass(voice, this.ctx.currentTime)
      return
    }
    this.playLive(previous, true)
  }

  releaseKeys(): void {
    this.liveOrder = []
    for (const midi of [...this.stackNotes.keys()]) this.stackUp(midi)
    if (this.growl && this.ctx && !(this.playing && this.hooks.read().growl.enabled)) {
      releaseGrowl(this.growl, this.ctx.currentTime)
    }
    if (this.guitar && this.ctx && !(this.playing && this.hooks.read().guitar.enabled)) {
      releaseGuitar(this.guitar, this.ctx.currentTime)
    }
    if (!this.ctx) return
    const time = this.ctx.currentTime
    for (const voice of Object.values(this.live)) {
      if (voice) releaseBass(voice, time)
    }
  }

  sync(): void {
    const ctx = this.ctx
    const master = this.master
    const compressor = this.compressor
    const makeup = this.makeup
    const delay = this.delay
    const feedback = this.feedback
    if (!ctx || !master || !compressor || !makeup || !delay || !feedback) return
    const state = this.hooks.read()
    const now = ctx.currentTime
    master.gain.setTargetAtTime(state.mixer.master / 100, now, 0.02)
    compressor.threshold.setTargetAtTime(-42 + (state.compressor.threshold / 100) * 34, now, 0.05)
    compressor.ratio.setTargetAtTime(1 + (state.compressor.amount / 100) * 7, now, 0.05)
    makeup.gain.setTargetAtTime(1 + (state.compressor.amount / 100) * 0.45, now, 0.05)
    const seconds = Math.min(2.8, Math.max(0.02, stepDurationSeconds(state.bpm) * state.delay.steps))
    delay.delayTime.setTargetAtTime(seconds, now, 0.03)
    feedback.gain.setTargetAtTime((state.delay.feedback / 100) * 0.86, now, 0.03)
    const curveStamp = `${state.distortion.amount}:${state.distortion.shape}`
    if (curveStamp !== this.curveStamp) {
      this.curveStamp = curveStamp
      const curve = distortionCurve(state.distortion.amount, state.distortion.shape)
      for (const channel of Object.values(this.channels)) {
        if (channel) channel.shaper.curve = curve
      }
    }
    for (const id of ["bassA", "bassB", "warm", "punch"] as const) {
      const channel = this.channels[id]
      if (!channel) continue
      const strip = state.mixer[id]
      const level = strip.on ? strip.level / 100 : 0
      channel.fader.gain.setTargetAtTime(level, now, 0.015)
      channel.pan.pan.setTargetAtTime(strip.pan / 100, now, 0.015)
      channel.send.gain.setTargetAtTime(strip.on ? strip.delay / 100 : 0, now, 0.015)
      const driven = state.distortion[id]
      channel.dry.gain.setTargetAtTime(driven ? 0 : 1, now, 0.008)
      channel.wet.gain.setTargetAtTime(driven ? 1 : 0, now, 0.008)
      this.routeFilter(channel, id, state, now)
    }
    const toneStamp = `${state.filter.target}|${state.filter.mode}|${state.filter.frequency}`
    this.filterStamp = toneStamp
    if (this.stackNode) applyStackTone(this.stackNode, state.stack.tone, now, true)
    if (this.droneBed) applyDroneBed(this.droneBed, state.drone, now, true)
    if (this.guitar) applyGuitar(this.guitar, state.guitar.tone, now)
    if (state.drone.enabled) this.requestPaint()
  }

  private routeFilter(channel: Channel, id: MachineId, state: StudioState, now: number): void {
    const active = state.filter.target === id
    const stamp = `${state.filter.target}|${state.filter.mode}|${state.filter.frequency}`
    if (!active) {
      if (channel.filter.type !== "lowpass") channel.filter.type = "lowpass"
      channel.filter.Q.setTargetAtTime(0.7, now, 0.02)
      if (stamp !== this.filterStamp) {
        channel.filter.frequency.cancelScheduledValues(now)
        channel.filter.frequency.setTargetAtTime(18000, now, 0.03)
      }
      return
    }
    if (channel.filter.type !== state.filter.mode) channel.filter.type = state.filter.mode
    channel.filter.Q.setTargetAtTime(0.6 + (state.filter.resonance / 100) * 12, now, 0.03)
    if (stamp !== this.filterStamp) {
      channel.filter.frequency.cancelScheduledValues(now)
        channel.filter.frequency.setTargetAtTime(Math.max(40, bassCutoffHz(state.filter.frequency)), now, 0.04)
    }
  }

  private async createContext(): Promise<void> {
    const ctx = new AudioContext()
    const graph = createStudioGraph(ctx)
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    graph.makeup.connect(ctx.destination)
    graph.makeup.connect(analyser)
    const noise = createNoiseBuffer(ctx)
    const stack = await createStackNode(ctx)
    stack.connect(graph.master)
    const growl = createGrowl(ctx, graph.master)
    const guitar = createGuitar(ctx, graph.master)
    const drone = createDroneBed(ctx, graph.master, noise)
    this.ctx = ctx
    this.master = graph.master
    this.makeup = graph.makeup
    this.compressor = graph.compressor
    this.analyser = analyser
    this.delay = graph.delay
    this.feedback = graph.feedback
    this.graph = graph
    this.channels = graph.channels
    this.noise = noise
    this.stackNode = stack
    this.memory.stack = stack
    this.growl = growl
    this.memory.growl = growl
    this.guitar = guitar
    this.memory.guitar = guitar
    this.droneBed = drone
  }

  private pump = (): void => {
    if (!this.playing || !this.ctx || !this.noise || !this.graph) return
    const state = this.hooks.read()
    const horizon = this.ctx.currentTime + LOOKAHEAD
    const graph = this.graph
    let guard = 0
    while (this.nextTime < horizon && guard < 64) {
      this.upcoming.push({ step: this.step, bar: this.bar, time: this.nextTime })
      scheduleStep(this.ctx, graph, this.noise, state, this.bar, this.step, this.nextTime, this.memory)
      this.step += 1
      if (this.step >= STEP_COUNT) {
        this.step = 0
        if (state.mode === "song") this.bar = nextSongBar(state.loopStart, state.loopBars, this.bar)
      }
      this.nextTime += stepDurationSeconds(state.bpm)
      guard += 1
    }
    this.timer = window.setTimeout(this.pump, TICK_MS)
  }

  private playLive(midi: number, glide: boolean): void {
    const ctx = this.ctx
    const bus = this.channels[this.focus]?.bus
    if (!ctx || !bus) return
    let voice = this.live[this.focus]
    if (!voice) {
      voice = createBass(ctx, bus)
      this.live[this.focus] = voice
    }
    const tone = effectiveBassTone(this.hooks.read(), this.focus)
    soundBass(voice, ctx.currentTime, midi, glide, false, tone, 0.05)
    this.requestPaint()
  }

  private startBar(state: StudioState): number {
    const end = state.loopStart + state.loopBars
    if (state.songIndex >= state.loopStart && state.songIndex < end) return state.songIndex
    return state.loopStart
  }

  private requestPaint(): void {
    if (this.painting) return
    this.painting = true
    this.frame = requestAnimationFrame(this.paint)
  }

  private paint = (): void => {
    this.painting = false
    if (!this.ctx) return
    const now = this.ctx.currentTime
    let currentStep = -1
    let currentBar = this.bar
    for (const event of this.upcoming) {
      if (event.time <= now) {
        currentStep = event.step
        currentBar = event.bar
      }
    }
    if (this.upcoming.length > 32) {
      this.upcoming = this.upcoming.filter((event) => event.time > now - 0.05)
    }
    const key = `${currentBar}:${currentStep}`
    if (this.playing && currentStep >= 0 && key !== this.shown) {
      this.shown = key
      this.hooks.onStep(currentStep, currentBar)
    }
    if (this.analyser && this.meter) {
      this.analyser.getByteTimeDomainData(this.meterData)
      let peak = 0
      for (let index = 0; index < this.meterData.length; index += 1) {
        const sample = Math.abs((this.meterData[index] ?? 128) - 128) / 128
        if (sample > peak) peak = sample
      }
      this.meter.style.transform = `scaleX(${Math.min(1, peak * 2.4)})`
      this.meter.dataset.level = peak.toFixed(3)
    }
    if (this.playing || this.liveOrder.length > 0 || this.hooks.read().drone.enabled) this.requestPaint()
  }
}

