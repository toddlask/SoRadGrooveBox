import { triggerHat, triggerKick, triggerPerc, triggerSnare, createNoiseBuffer } from "@/lib/audio/drums"
import { releaseVoice, retuneVoice, startVoice, sustainLevel } from "@/lib/audio/synth"
import { chordMidis, resolveArpMidis, SCALE_INTERVALS } from "@/lib/music/harmony"
import { stepInterval } from "@/lib/music/timing"
import { hitsAt } from "@/lib/music/groove"
import { STEP_COUNT, assertNever, type DrumId, type GrooveState } from "@/lib/music/types"

export type AudioStatus = "idle" | "suspended" | "running" | "closed"

type Hooks = {
  read: () => GrooveState
  onStep: (step: number) => void
  onStatus: (status: AudioStatus) => void
}

const LOOKAHEAD = 0.12
const TICK_MS = 25
const MAX_ARP_VOICES = 8

export class GrooveEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private analyser: AnalyserNode | null = null
  private noise: AudioBuffer | null = null
  private timer = 0
  private frame = 0
  private painting = false
  private playing = false
  private step = 0
  private nextTime = 0
  private shownStep = -1
  private hat: GainNode | null = null
  private readonly keys = new Map<number, ReturnType<typeof startVoice>>()
  private arp: ReturnType<typeof startVoice>[] = []
  private upcoming: { step: number; time: number }[] = []
  private meter: HTMLElement | null = null
  private readonly meterData = new Uint8Array(256)

  constructor(private readonly hooks: Hooks) {}

  isPlaying(): boolean {
    return this.playing
  }

  setMeter(node: HTMLElement | null): void {
    this.meter = node
  }

  async start(): Promise<void> {
    const ctx = await this.ensure()
    if (this.playing) return
    this.playing = true
    this.step = 0
    this.nextTime = ctx.currentTime + 0.05
    this.shownStep = -2
    this.upcoming = []
    this.pump()
    this.requestPaint()
  }

  stop(): void {
    this.playing = false
    window.clearTimeout(this.timer)
    this.upcoming = []
    this.shownStep = -1
    this.hooks.onStep(-1)
    if (!this.ctx) return
    const time = this.ctx.currentTime
    this.chokeHats(time)
    this.releaseArp(time, 0.03)
  }

  shutdown(): void {
    this.playing = false
    window.clearTimeout(this.timer)
    cancelAnimationFrame(this.frame)
    this.painting = false
    const ctx = this.ctx
    this.ctx = null
    this.master = null
    this.analyser = null
    this.noise = null
    this.keys.clear()
    this.arp = []
    if (ctx && ctx.state !== "closed") void ctx.close()
  }

  async ensure(): Promise<AudioContext> {
    if (!this.ctx || this.ctx.state === "closed") this.createContext()
    const ctx = this.ctx
    if (!ctx) throw new Error("Audio context unavailable")
    if (ctx.state !== "running") await ctx.resume()
    this.hooks.onStatus(ctx.state === "running" ? "running" : "suspended")
    if (ctx.state !== "running") throw new Error("Audio context did not start")
    return ctx
  }

  keyDown(midi: number): void {
    if (!this.ctx || !this.master) return
    const existing = this.keys.get(midi)
    if (existing) releaseVoice(existing, this.ctx, this.ctx.currentTime, 0.02, 0.0001)
    const voice = startVoice(
      this.ctx,
      this.master,
      midi,
      this.ctx.currentTime,
      this.hooks.read().synth,
    )
    this.keys.set(midi, voice)
    this.requestPaint()
  }

  keyUp(midi: number): void {
    const voice = this.keys.get(midi)
    if (!voice || !this.ctx) return
    this.keys.delete(midi)
    releaseVoice(voice, this.ctx, this.ctx.currentTime, this.hooks.read().synth.release, 0.0001)
  }

  releaseKeys(): void {
    if (!this.ctx) {
      this.keys.clear()
      return
    }
    for (const midi of this.keys.keys()) this.keyUp(midi)
  }

  syncSynth(): void {
    if (!this.ctx) return
    const params = this.hooks.read().synth
    const time = this.ctx.currentTime
    for (const voice of this.keys.values()) retuneVoice(voice, params, time)
    for (const voice of this.arp) retuneVoice(voice, params, time)
  }

  private createContext(): void {
    const ctx = new AudioContext()
    const master = ctx.createGain()
    master.gain.value = 0.78
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -16
    compressor.knee.value = 16
    compressor.ratio.value = 3
    compressor.attack.value = 0.004
    compressor.release.value = 0.18
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    master.connect(compressor)
    compressor.connect(ctx.destination)
    master.connect(analyser)
    this.ctx = ctx
    this.master = master
    this.analyser = analyser
    this.noise = createNoiseBuffer(ctx)
  }

  private pump = (): void => {
    if (!this.playing || !this.ctx || !this.master || !this.noise) return
    const horizon = this.ctx.currentTime + LOOKAHEAD
    const state = this.hooks.read()
    while (this.nextTime < horizon) {
      this.scheduleStep(state, this.step, this.nextTime)
      const interval = stepInterval(state.bpm, state.swing, this.step)
      this.step = (this.step + 1) % STEP_COUNT
      this.nextTime += interval
    }
    this.timer = window.setTimeout(this.pump, TICK_MS)
  }

  private scheduleStep(state: GrooveState, step: number, time: number): void {
    if (!this.ctx || !this.master || !this.noise) return
    this.upcoming.push({ step, time })
    const hits = hitsAt(state.drums, state.mutes, step)
    for (const hit of hits) this.triggerDrum(hit, time)
    if (!state.arpEnabled) return
    const midi = this.arpMidi(state, step)
    if (midi === null) return
    const voice = startVoice(this.ctx, this.master, midi, time, state.synth)
    const gate = Math.max(0.05, stepInterval(state.bpm, state.swing, step) * 0.8)
    releaseVoice(voice, this.ctx, time + gate, state.synth.release, sustainLevel(state.synth))
    this.arp.push(voice)
    if (this.arp.length > MAX_ARP_VOICES) {
      const oldest = this.arp.shift()
      if (oldest) releaseVoice(oldest, this.ctx, time, 0.03, 0.0001)
    }
  }

  private triggerDrum(hit: DrumId, time: number): void {
    if (!this.ctx || !this.master || !this.noise) return
    switch (hit) {
      case "kick":
        triggerKick(this.ctx, this.master, time)
        return
      case "snare":
        triggerSnare(this.ctx, this.master, this.noise, time)
        return
      case "hat":
        this.chokeHats(time)
        this.hat = triggerHat(this.ctx, this.master, this.noise, time, false)
        return
      case "openHat":
        this.chokeHats(time)
        this.hat = triggerHat(this.ctx, this.master, this.noise, time, true)
        return
      case "perc":
        triggerPerc(this.ctx, this.master, time)
        return
      default:
        assertNever(hit)
    }
  }

  private arpMidi(state: GrooveState, step: number): number | null {
    const tones = chordMidis({
      rootPc: state.root,
      octave: state.arpOctave,
      scale: SCALE_INTERVALS[state.scale],
      degree: state.chordDegree,
      toneCount: state.chordSize,
      spreadOctave: state.spreadOctave,
    })
    return resolveArpMidis(state.arpSteps, tones)[step] ?? null
  }

  private chokeHats(time: number): void {
    if (!this.hat) return
    const gain = this.hat.gain
    gain.cancelScheduledValues(time)
    gain.setValueAtTime(0.0001, time)
    this.hat = null
  }

  private releaseArp(time: number, release: number): void {
    if (!this.ctx) return
    for (const voice of this.arp) releaseVoice(voice, this.ctx, time, release, 0.0001)
    this.arp = []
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
    let current = -1
    for (const event of this.upcoming) {
      if (event.time <= now) current = event.step
    }
    if (this.upcoming.length > 32) {
      this.upcoming = this.upcoming.filter((event) => event.time > now - 0.05)
    }
    if (this.playing && current !== this.shownStep && current >= 0) {
      this.shownStep = current
      this.hooks.onStep(current)
    }
    if (this.analyser && this.meter) {
      this.analyser.getByteTimeDomainData(this.meterData)
      let peak = 0
      for (let index = 0; index < this.meterData.length; index += 1) {
        const sample = Math.abs((this.meterData[index] ?? 128) - 128) / 128
        if (sample > peak) peak = sample
      }
      this.meter.style.transform = `scaleX(${Math.min(1, peak * 2)})`
      this.meter.dataset.level = peak.toFixed(3)
    }
    if (this.playing || this.keys.size > 0) this.requestPaint()
  }
}
