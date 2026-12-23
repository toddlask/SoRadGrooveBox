import { BassVoice, bassSwingTime, type BassMeterListener } from "@/lib/audio/bass"
import { DrumKit, swingOffset, type DrumMeterListener } from "@/lib/audio/drums"
import { Synth1Voice, synth1SwingTime, type Synth1MeterListener } from "@/lib/audio/synth1"
import { STEPS, type StudioState, type TrackId } from "@/lib/studio"

export type StepHandler = (stepIndex: number, audioTime: number, stepDuration: number) => void

export type TransportListener = (playing: boolean, playhead: number) => void
export type MeterListener = (lit: number) => void

const TRACK_IDS: TrackId[] = ["drums", "bass", "synth1", "synth2"]
const LOOKAHEAD_MS = 25
const SCHEDULE_AHEAD_S = 0.1
const START_DELAY_S = 0.05
const GAIN_TAU = 0.02
const METER_SEGMENTS = 24
const PREVIEW_GAIN = 0.09
const PREVIEW_GAIN_DOWNBEAT = 0.13

type ScheduledUi = {
  step: number
  time: number
  stopAfter: boolean
}

export function sixteenthDuration(bpm: number): number {
  return 60 / Math.max(1, bpm) / 4
}

export function volumeToGain(volume: number, muted: boolean): number {
  if (muted) return 0
  return Math.min(1, Math.max(0, volume / 100))
}

function emptySteps(): boolean[] {
  return Array.from({ length: STEPS }, () => false)
}

export class GrooveEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private masterAnalyser: AnalyserNode | null = null
  private meterBytes: Uint8Array<ArrayBuffer> | null = null
  private timer: number | null = null
  private raf: number | null = null
  private drumsMeterUnsub: (() => void) | null = null
  private bassMeterUnsub: (() => void) | null = null
  private synth1MeterUnsub: (() => void) | null = null
  private playing = false
  private loop = true
  private bpm = 130
  private volume = 70
  private muted = false
  private currentStep = 0
  private nextNoteTime = 0
  private playhead = -1
  private meter = 0
  private lastLit = -1
  private stopAtTime: number | null = null
  private pendingUi: ScheduledUi[] = []
  private previewClicks = true
  private drums = new DrumKit()
  private bass = new BassVoice()
  private synth1 = new Synth1Voice()
  private drumsSwing = 0
  private bassSwing = 0
  private synth1Swing = 0
  private handlers = new Map<TrackId, StepHandler>()
  private drumsMeterListeners = new Set<DrumMeterListener>()
  private bassMeterListeners = new Set<BassMeterListener>()
  private synth1MeterListeners = new Set<Synth1MeterListener>()
  private activeSteps: Record<TrackId, boolean[]> = {
    drums: emptySteps(),
    bass: emptySteps(),
    synth1: emptySteps(),
    synth2: emptySteps(),
  }
  private transportListeners = new Set<TransportListener>()
  private meterListeners = new Set<MeterListener>()

  onStep(track: TrackId, handler: StepHandler | null): void {
    switch (track) {
      case "drums":
      case "bass":
      case "synth1":
      case "synth2":
        if (handler) this.handlers.set(track, handler)
        else this.handlers.delete(track)
        return
      default: {
        const exhaustive: never = track
        return exhaustive
      }
    }
  }

  setPreviewClicks(enabled: boolean): void {
    this.previewClicks = enabled
  }

  setActiveSteps(track: TrackId, steps: boolean[]): void {
    this.activeSteps[track] = steps
  }

  setLoop(loop: boolean): void {
    this.loop = loop
    if (loop) {
      this.stopAtTime = null
      for (const event of this.pendingUi) event.stopAfter = false
      return
    }
    if (!this.playing) return
    const last = this.pendingUi[this.pendingUi.length - 1]
    if (last?.step === STEPS - 1) {
      last.stopAfter = true
      this.stopAtTime = last.time + sixteenthDuration(this.bpm)
    }
  }

  setBpm(bpm: number): void {
    this.bpm = bpm
  }

  setVolume(volume: number): void {
    this.volume = volume
    this.applyGain()
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    this.applyGain()
  }

  subscribeTransport(listener: TransportListener): () => void {
    this.transportListeners.add(listener)
    return () => this.transportListeners.delete(listener)
  }

  subscribeMeter(listener: MeterListener): () => void {
    this.meterListeners.add(listener)
    return () => this.meterListeners.delete(listener)
  }

  subscribeDrumsMeter(listener: DrumMeterListener): () => void {
    this.drumsMeterListeners.add(listener)
    return () => this.drumsMeterListeners.delete(listener)
  }

  subscribeBassMeter(listener: BassMeterListener): () => void {
    this.bassMeterListeners.add(listener)
    return () => this.bassMeterListeners.delete(listener)
  }

  subscribeSynth1Meter(listener: Synth1MeterListener): () => void {
    this.synth1MeterListeners.add(listener)
    return () => this.synth1MeterListeners.delete(listener)
  }

  setStudioState(state: StudioState): void {
    this.drumsSwing = state.drums.swing
    this.bassSwing = state.bass.swing
    this.synth1Swing = state.synth1.swing
    this.drums.setState(state)
    this.bass.setState(state)
    this.synth1.setState(state)
  }

  getMasterGain(): GainNode | null {
    return this.masterGain
  }

  getContext(): AudioContext | null {
    return this.ctx
  }

  async play(): Promise<void> {
    const ctx = await this.ensureContext()
    if (this.playing) return
    this.playing = true
    this.drums.setPlaying(true)
    this.bass.setPlaying(true)
    this.synth1.setPlaying(true)
    this.currentStep = 0
    this.nextNoteTime = ctx.currentTime + START_DELAY_S
    this.stopAtTime = null
    this.pendingUi = []
    this.emitTransport()
    this.startScheduler()
    this.startMeter()
  }

  stop(): void {
    this.halt(true)
  }

  dispose(): void {
    this.halt(false)
    this.stopMeter()
    this.transportListeners.clear()
    this.meterListeners.clear()
    this.drumsMeterListeners.clear()
    this.bassMeterListeners.clear()
    this.synth1MeterListeners.clear()
    this.handlers.clear()
    this.drums.dispose()
    this.bass.dispose()
    this.synth1.dispose()
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
      this.masterGain = null
      this.masterAnalyser = null
      this.meterBytes = null
    }
  }

  private async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const ctx = new AudioContext()
      const masterGain = ctx.createGain()
      const masterAnalyser = ctx.createAnalyser()
      masterAnalyser.fftSize = 256
      masterAnalyser.smoothingTimeConstant = 0.35
      masterGain.connect(masterAnalyser)
      masterAnalyser.connect(ctx.destination)
      this.ctx = ctx
      this.masterGain = masterGain
      this.masterAnalyser = masterAnalyser
      this.meterBytes = new Uint8Array(masterAnalyser.fftSize)
      this.drums.attach(ctx, masterGain)
      this.bass.attach(ctx, masterGain)
      this.synth1.attach(ctx, masterGain)
      this.applyGain(true)
      this.startMeter()
    }
    if (this.ctx.state === "suspended") await this.ctx.resume()
    return this.ctx
  }

  private applyGain(immediate = false): void {
    if (!this.ctx || !this.masterGain) return
    const target = volumeToGain(this.volume, this.muted)
    const now = this.ctx.currentTime
    if (immediate) {
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setValueAtTime(target, now)
      return
    }
    this.masterGain.gain.setTargetAtTime(target, now, GAIN_TAU)
  }

  private startScheduler(): void {
    this.stopScheduler()
    this.timer = window.setInterval(() => this.tick(), LOOKAHEAD_MS)
    this.tick()
  }

  private stopScheduler(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
  }

  private tick(): void {
    const ctx = this.ctx
    if (!ctx || !this.playing) return

    this.flushPlayhead(ctx.currentTime)
    if (!this.playing) return

    if (this.stopAtTime !== null && ctx.currentTime >= this.stopAtTime) {
      this.halt(true)
      return
    }

    while (this.nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD_S) {
      if (this.stopAtTime !== null) break
      const duration = sixteenthDuration(this.bpm)
      this.scheduleStep(this.currentStep, this.nextNoteTime, duration)
      const stopAfter = !this.loop && this.currentStep === STEPS - 1
      this.pendingUi.push({
        step: this.currentStep,
        time: this.nextNoteTime,
        stopAfter,
      })
      this.nextNoteTime += duration
      if (stopAfter) {
        this.stopAtTime = this.nextNoteTime
        break
      }
      this.currentStep = (this.currentStep + 1) % STEPS
    }
  }

  private scheduleStep(step: number, audioTime: number, stepDuration: number): void {
    const drumsTime = audioTime + swingOffset(step, stepDuration, this.drumsSwing)
    const bassTime = bassSwingTime(step, audioTime, stepDuration, this.bassSwing)
    const synth1Time = synth1SwingTime(step, audioTime, stepDuration, this.synth1Swing)
    this.drums.trigger(step, drumsTime)
    this.bass.trigger(step, bassTime, stepDuration)
    this.synth1.trigger(step, synth1Time, stepDuration)
    for (const track of TRACK_IDS) {
      const time =
        track === "drums" ? drumsTime : track === "bass" ? bassTime : track === "synth1" ? synth1Time : audioTime
      this.handlers.get(track)?.(step, time, stepDuration)
    }
    if (this.previewClicks && this.shouldPreview(step)) {
      this.triggerPreview(step, audioTime)
    }
  }

  private shouldPreview(step: number): boolean {
    return this.activeSteps.synth2[step]
  }

  private triggerPreview(step: number, audioTime: number): void {
    const ctx = this.ctx
    const masterGain = this.masterGain
    if (!ctx || !masterGain) return

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const downbeat = step === 0
    osc.type = "sine"
    osc.frequency.setValueAtTime(downbeat ? 1320 : 880, audioTime)
    const peak = downbeat ? PREVIEW_GAIN_DOWNBEAT : PREVIEW_GAIN
    gain.gain.setValueAtTime(0.0001, audioTime)
    gain.gain.exponentialRampToValueAtTime(peak, audioTime + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, audioTime + 0.045)
    osc.connect(gain)
    gain.connect(masterGain)
    osc.start(audioTime)
    osc.stop(audioTime + 0.05)
    osc.onended = () => {
      osc.disconnect()
      gain.disconnect()
    }
  }

  private flushPlayhead(now: number): void {
    while (this.pendingUi.length > 0 && this.pendingUi[0].time <= now) {
      const event = this.pendingUi.shift()
      if (!event) break
      this.playhead = event.step
      this.emitTransport()
    }
  }

  private halt(resetPlayhead: boolean): void {
    const wasPlaying = this.playing
    this.playing = false
    this.drums.setPlaying(false)
    this.bass.setPlaying(false)
    this.synth1.setPlaying(false)
    this.stopScheduler()
    this.pendingUi = []
    this.stopAtTime = null
    this.currentStep = 0
    if (resetPlayhead) this.playhead = -1
    if (wasPlaying || resetPlayhead) this.emitTransport()
  }

  private startMeter(): void {
    if (this.raf !== null) return
    const frame = () => {
      this.raf = window.requestAnimationFrame(frame)
      this.sampleMeter()
    }
    this.raf = window.requestAnimationFrame(frame)
    const unsub = this.drums.subscribeMeter((lit) => {
      for (const listener of this.drumsMeterListeners) listener(lit)
    })
    this.drumsMeterUnsub = unsub
    this.bassMeterUnsub = this.bass.subscribeMeter((lit) => {
      for (const listener of this.bassMeterListeners) listener(lit)
    })
    this.synth1MeterUnsub = this.synth1.subscribeMeter((lit) => {
      for (const listener of this.synth1MeterListeners) listener(lit)
    })
  }

  private stopMeter(): void {
    if (this.raf !== null) {
      window.cancelAnimationFrame(this.raf)
      this.raf = null
    }
    this.drumsMeterUnsub?.()
    this.drumsMeterUnsub = null
    this.bassMeterUnsub?.()
    this.bassMeterUnsub = null
    this.synth1MeterUnsub?.()
    this.synth1MeterUnsub = null
  }

  private sampleMeter(): void {
    const analyser = this.masterAnalyser
    const bytes = this.meterBytes
    let instant = 0
    if (analyser && bytes && this.ctx && this.ctx.state === "running" && !this.muted) {
      analyser.getByteTimeDomainData(bytes)
      let sum = 0
      let peak = 0
      for (let i = 0; i < bytes.length; i += 1) {
        const sample = (bytes[i] - 128) / 128
        sum += sample * sample
        const abs = Math.abs(sample)
        if (abs > peak) peak = abs
      }
      const rms = Math.sqrt(sum / bytes.length)
      const amplitude = Math.min(1, Math.max(rms * 4.2, peak * 1.15))
      instant = amplitude * METER_SEGMENTS
    }

    const next =
      instant > this.meter ? instant : Math.max(instant, this.meter - 0.55)
    if (Math.abs(next - this.meter) < 0.02 && next < 0.05) {
      if (this.meter !== 0) {
        this.meter = 0
        this.emitMeter()
      }
    } else {
      this.meter = next
      this.emitMeter()
    }
    this.drums.sampleMeter()
    this.bass.sampleMeter()
    this.synth1.sampleMeter()
  }

  private emitTransport(): void {
    for (const listener of this.transportListeners) listener(this.playing, this.playhead)
  }

  private emitMeter(): void {
    const lit = Math.max(0, Math.min(METER_SEGMENTS, Math.round(this.meter)))
    if (lit === this.lastLit) return
    this.lastLit = lit
    for (const listener of this.meterListeners) listener(lit)
  }
}
