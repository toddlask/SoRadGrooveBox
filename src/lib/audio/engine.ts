import { createBass, releaseBass, soundBass, stopBass, type BassNodes } from "@/lib/audio/bass"
import { chokeGain, createNoiseBuffer, triggerVoice } from "@/lib/audio/voices"
import {
  bassCutoffHz,
  bassEvent,
  effectiveBassTone,
  kitHits,
  nextSongBar,
  playbackAt,
  type Playback,
  type PlayingBass,
  type PlayingKit,
} from "@/lib/music/studio"
import { shuffleDelaySeconds, stepDurationSeconds } from "@/lib/music/timing"
import {
  PUNCH_VOICES,
  STEP_COUNT,
  WARM_VOICES,
  type BassId,
  type BassStep,
  type KitId,
  type MachineId,
  type PunchVoice,
  type StudioState,
  type WarmVoice,
} from "@/lib/music/types"

export type AudioStatus = "idle" | "suspended" | "running" | "closed"

type Hooks = {
  read: () => StudioState
  onStep: (step: number, bar: number) => void
  onStatus: (status: AudioStatus) => void
}

type Channel = {
  bus: GainNode
  dry: GainNode
  wet: GainNode
  shaper: WaveShaperNode
  filter: BiquadFilterNode
  fader: GainNode
  pan: StereoPannerNode
  send: GainNode
}

const LOOKAHEAD = 0.12
const TICK_MS = 25
const REST: BassStep = { midi: 36, gate: false, accent: false, slide: false }

function distortionCurve(amount: number, shape: number): Float32Array<ArrayBuffer> {
  const samples = 257
  const curve = new Float32Array(new ArrayBuffer(samples * 4))
  const drive = 1 + (amount / 100) * (6 + (shape / 100) * 16)
  const soften = shape / 100
  const norm = Math.tanh(drive)
  for (let index = 0; index < samples; index += 1) {
    const x = (index / (samples - 1)) * 2 - 1
    const hard = Math.max(-1, Math.min(1, x * drive))
    const soft = Math.tanh(x * drive)
    curve[index] = (hard * (1 - soften) + soft * soften) / norm
  }
  return curve
}

export class GrooveEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private makeup: GainNode | null = null
  private compressor: DynamicsCompressorNode | null = null
  private analyser: AnalyserNode | null = null
  private delay: DelayNode | null = null
  private feedback: GainNode | null = null
  private noise: AudioBuffer | null = null
  private channels: Partial<Record<MachineId, Channel>> = {}
  private sequence: Partial<Record<BassId, BassNodes>> = {}
  private live: Partial<Record<BassId, BassNodes>> = {}
  private prior: Record<BassId, BassStep | null> = { bassA: null, bassB: null }
  private hats: Record<KitId, GainNode | null> = { warm: null, punch: null }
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
    this.prior = { bassA: null, bassB: null }
    this.releaseSequence(ctx.currentTime)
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
    const time = this.ctx.currentTime
    this.releaseSequence(time)
    chokeGain(this.hats.warm, time)
    chokeGain(this.hats.punch, time)
    this.hats = { warm: null, punch: null }
    this.prior = { bassA: null, bassB: null }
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
    this.channels = {}
    this.sequence = {}
    this.live = {}
    this.liveOrder = []
    if (ctx && ctx.state !== "closed") void ctx.close()
  }

  async ensure(): Promise<AudioContext> {
    if (!this.ctx || this.ctx.state === "closed") this.createContext()
    const ctx = this.ctx
    if (!ctx) throw new Error("Audio context unavailable")
    if (ctx.state !== "running") await ctx.resume()
    this.hooks.onStatus(ctx.state === "running" ? "running" : "suspended")
    if (ctx.state !== "running") throw new Error("Audio context did not start")
    this.sync()
    return ctx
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

  private createContext(): void {
    const ctx = new AudioContext()
    const master = ctx.createGain()
    master.gain.value = 0.78
    const compressor = ctx.createDynamicsCompressor()
    compressor.knee.value = 12
    compressor.attack.value = 0.008
    compressor.release.value = 0.2
    const makeup = ctx.createGain()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    const delay = ctx.createDelay(3)
    const tone = ctx.createBiquadFilter()
    tone.type = "lowpass"
    tone.frequency.value = 3200
    const feedback = ctx.createGain()
    feedback.gain.value = 0.35
    const wet = ctx.createGain()
    delay.connect(tone)
    tone.connect(feedback)
    feedback.connect(delay)
    tone.connect(wet)
    wet.connect(master)
    master.connect(compressor)
    compressor.connect(makeup)
    makeup.connect(ctx.destination)
    makeup.connect(analyser)
    const ids: MachineId[] = ["bassA", "bassB", "warm", "punch"]
    const channels: Partial<Record<MachineId, Channel>> = {}
    for (const id of ids) channels[id] = this.createChannel(ctx, master, delay)
    this.ctx = ctx
    this.master = master
    this.makeup = makeup
    this.compressor = compressor
    this.analyser = analyser
    this.delay = delay
    this.feedback = feedback
    this.channels = channels
    this.noise = createNoiseBuffer(ctx)
  }

  private createChannel(ctx: AudioContext, master: GainNode, delay: DelayNode): Channel {
    const bus = ctx.createGain()
    const dry = ctx.createGain()
    const wet = ctx.createGain()
    const shaper = ctx.createWaveShaper()
    shaper.oversample = "2x"
    shaper.curve = distortionCurve(0, 0)
    const filter = ctx.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.value = 18000
    filter.Q.value = 0.7
    const fader = ctx.createGain()
    const pan = ctx.createStereoPanner()
    const send = ctx.createGain()
    send.gain.value = 0
    wet.gain.value = 0
    bus.connect(dry)
    bus.connect(wet)
    wet.connect(shaper)
    dry.connect(filter)
    shaper.connect(filter)
    filter.connect(fader)
    fader.connect(pan)
    pan.connect(master)
    fader.connect(send)
    send.connect(delay)
    return { bus, dry, wet, shaper, filter, fader, pan, send }
  }

  private pump = (): void => {
    if (!this.playing || !this.ctx || !this.noise) return
    const state = this.hooks.read()
    const horizon = this.ctx.currentTime + LOOKAHEAD
    let guard = 0
    while (this.nextTime < horizon && guard < 64) {
      this.schedule(state, this.bar, this.step, this.nextTime)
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

  private schedule(state: StudioState, bar: number, step: number, grid: number): void {
    if (!this.ctx || !this.noise) return
    this.upcoming.push({ step, bar, time: grid })
    const play = playbackAt(state, bar)
    this.scheduleBass("bassA", play.bassA, state, step, grid)
    this.scheduleBass("bassB", play.bassB, state, step, grid)
    if (play.warm.enabled) this.scheduleWarm(play.warm, state, step, grid)
    else chokeGain(this.hats.warm, this.when(grid, state, play.warm.pattern.shuffle, step))
    if (play.punch.enabled) this.schedulePunch(play.punch, state, step, grid)
    else chokeGain(this.hats.punch, this.when(grid, state, play.punch.pattern.shuffle, step))
    this.scheduleFilter(play, state, step, grid)
  }

  private when(grid: number, state: StudioState, swings: boolean, step: number): number {
    if (!swings) return grid
    return grid + shuffleDelaySeconds(state.bpm, state.shuffle, step)
  }

  private scheduleBass(id: BassId, playing: PlayingBass, state: StudioState, step: number, grid: number): void {
    if (!this.ctx) return
    const when = this.when(grid, state, playing.pattern.shuffle, step)
    const current = playing.pattern.steps[step] ?? REST
    if (!playing.enabled) {
      this.prior[id] = REST
      const voice = this.sequence[id]
      if (voice) releaseBass(voice, when)
      return
    }
    const event = bassEvent(current, this.prior[id])
    this.prior[id] = current
    const voice = this.sequenceVoice(id)
    if (event.kind === "silent") {
      releaseBass(voice, when)
      return
    }
    const glide = Math.min(0.09, Math.max(0.02, stepDurationSeconds(state.bpm) * 0.55))
    soundBass(voice, when, event.midi, event.glide, event.accent, playing.tone, glide)
  }

  private scheduleWarm(playing: PlayingKit<WarmVoice>, state: StudioState, step: number, grid: number): void {
    if (!this.ctx || !this.noise) return
    const when = this.when(grid, state, playing.pattern.shuffle, step)
    const bus = this.channels.warm?.bus
    if (!bus) return
    const mutes = muteMap(WARM_VOICES, playing.voices)
    for (const hit of kitHits(playing.pattern, WARM_VOICES, mutes, step)) {
      if (hit.voice === "hat" || hit.voice === "openHat") chokeGain(this.hats.warm, when)
      const node = triggerVoice(
        this.ctx,
        bus,
        this.noise,
        when,
        "warm",
        hit.voice,
        hit.hit,
        hit.accent,
        playing.voices[hit.voice],
      )
      if (node) this.hats.warm = node
    }
  }

  private schedulePunch(playing: PlayingKit<PunchVoice>, state: StudioState, step: number, grid: number): void {
    if (!this.ctx || !this.noise) return
    const when = this.when(grid, state, playing.pattern.shuffle, step)
    const bus = this.channels.punch?.bus
    if (!bus) return
    const mutes = muteMap(PUNCH_VOICES, playing.voices)
    for (const hit of kitHits(playing.pattern, PUNCH_VOICES, mutes, step)) {
      if (hit.voice === "hat" || hit.voice === "openHat") chokeGain(this.hats.punch, when)
      const node = triggerVoice(
        this.ctx,
        bus,
        this.noise,
        when,
        "punch",
        hit.voice,
        hit.hit,
        hit.accent,
        playing.voices[hit.voice],
      )
      if (node) this.hats.punch = node
    }
  }

  private scheduleFilter(play: Playback, state: StudioState, step: number, grid: number): void {
    const target = play.filter.target
    if (target === "off") return
    const channel = this.channels[target]
    if (!channel) return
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
    const when = this.when(grid, state, swings, step)
    const rest = Math.max(40, bassCutoffHz(play.filter.frequency))
    const open = Math.min(14000, rest * (1 + (play.filter.amount / 100) * (hit === "hard" ? 6 : 2.4)))
    const decay = 0.03 + (play.filter.decay / 100) * 0.32
    channel.filter.frequency.cancelScheduledValues(when)
    channel.filter.frequency.setValueAtTime(Math.max(rest, open), when)
    if (open > rest + 1) channel.filter.frequency.exponentialRampToValueAtTime(rest, when + decay)
  }

  private sequenceVoice(id: BassId): BassNodes {
    const existing = this.sequence[id]
    if (existing) return existing
    const ctx = this.ctx
    const bus = this.channels[id]?.bus
    if (!ctx || !bus) throw new Error("Audio graph is not ready")
    const voice = createBass(ctx, bus)
    this.sequence[id] = voice
    return voice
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

  private releaseSequence(time: number): void {
    for (const voice of Object.values(this.sequence)) {
      if (voice) stopBass(voice, time)
    }
    this.sequence = {}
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
    if (this.playing || this.liveOrder.length > 0) this.requestPaint()
  }
}

function muteMap<V extends string>(
  ids: readonly V[],
  voices: Record<V, { mute: boolean }>,
): Record<V, boolean> {
  const mutes = {} as Record<V, boolean>
  for (const id of ids) mutes[id] = voices[id].mute
  return mutes
}
