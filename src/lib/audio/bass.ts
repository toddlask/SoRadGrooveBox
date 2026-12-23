import { TRACK_TRIM, taperedGain } from "@/lib/audio/mix"
import { swingOffset } from "@/lib/audio/drums"
import {
  NOTES,
  STEPS,
  type Note,
  type StudioState,
  type SynthPattern,
  type SynthTrack,
  type Waveform,
} from "@/lib/studio"

export type BassMeterListener = (lit: number) => void

const GAIN_TAU = 0.01
const METER_SEGMENTS = 16
const C2 = 65.40639132514966
const PENTA: Note[] = ["C", "D#", "F", "G", "A#"]

function trackAudible(state: StudioState, mute: boolean, solo: boolean): boolean {
  if (mute) return false
  const anySolo = state.drums.solo || state.bass.solo || state.synth1.solo || state.synth2.solo
  return !anySolo || solo
}

function noteHz(note: Note, tune: number): number {
  const index = NOTES.indexOf(note)
  return C2 * 2 ** ((index + tune) / 12)
}

function cutoffHz(cutoff: number): number {
  const t = Math.max(0, Math.min(100, cutoff)) / 100
  return 70 * 2 ** (t * 5.2)
}

function resonanceQ(resonance: number): number {
  return 0.7 + (Math.max(0, Math.min(100, resonance)) / 100) * 11
}

function decaySeconds(decay: number): number {
  return 0.05 + (Math.max(0, Math.min(100, decay)) / 100) * 0.55
}

function oscType(waveform: Waveform): OscillatorType {
  switch (waveform) {
    case "Saw":
      return "sawtooth"
    case "Square":
      return "square"
    case "Sine":
      return "sine"
    case "Triangle":
      return "triangle"
    default: {
      const exhaustive: never = waveform
      return exhaustive
    }
  }
}

function makeSaturator(ctx: BaseAudioContext): WaveShaperNode {
  const shaper = ctx.createWaveShaper()
  const curve = new Float32Array(1024)
  for (let i = 0; i < curve.length; i += 1) {
    const x = (i / (curve.length - 1)) * 2 - 1
    curve[i] = Math.tanh(x * 1.35)
  }
  shaper.curve = curve
  shaper.oversample = "2x"
  return shaper
}

export class BassVoice {
  private ctx: BaseAudioContext | null = null
  private bassGain: GainNode | null = null
  private bassAnalyser: AnalyserNode | null = null
  private meterBytes: Uint8Array<ArrayBuffer> | null = null
  private osc: OscillatorNode | null = null
  private filter: BiquadFilterNode | null = null
  private amp: GainNode | null = null
  private mix: StudioState | null = null
  private track: SynthTrack | null = null
  private playing = false
  private gated = false
  private lastFreq = C2
  private lastStep = -1
  private meter = 0
  private lastLit = -1
  private listeners = new Set<BassMeterListener>()

  attach(ctx: BaseAudioContext, masterGain: GainNode): void {
    if (this.ctx === ctx && this.bassGain) return
    const bassGain = ctx.createGain()
    const bassAnalyser = ctx.createAnalyser()
    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const amp = ctx.createGain()
    const saturator = makeSaturator(ctx)
    bassAnalyser.fftSize = 256
    bassAnalyser.smoothingTimeConstant = 0.3
    filter.type = "lowpass"
    amp.gain.value = 0.0001
    osc.type = "sawtooth"
    osc.frequency.value = C2
    osc.connect(filter)
    filter.connect(amp)
    amp.connect(saturator)
    saturator.connect(bassGain)
    bassGain.connect(bassAnalyser)
    bassAnalyser.connect(masterGain)
    osc.start()
    this.ctx = ctx
    this.bassGain = bassGain
    this.bassAnalyser = bassAnalyser
    this.meterBytes = new Uint8Array(bassAnalyser.fftSize)
    this.osc = osc
    this.filter = filter
    this.amp = amp
    this.applyMix(true)
    this.applyTone()
  }

  setState(state: StudioState): void {
    this.mix = state
    this.track = state.bass
    this.applyMix()
    this.applyTone()
  }

  setPlaying(playing: boolean): void {
    this.playing = playing
    if (!playing) {
      this.release(this.ctx?.currentTime ?? 0)
      this.lastStep = -1
    }
    this.applyMix()
  }

  subscribeMeter(listener: BassMeterListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  trigger(step: number, audioTime: number, stepDuration: number): void {
    const track = this.track
    const osc = this.osc
    const filter = this.filter
    const amp = this.amp
    if (!track || !osc || !filter || !amp || !this.mix || !this.playing) return

    const pattern = track.patterns[track.pattern]
    const tied = step > 0 && this.lastStep === step - 1 && pattern.ties[step - 1] && this.gated
    const active = pattern.steps[step]
    this.lastStep = step

    if (!active && !tied) {
      this.release(audioTime)
      return
    }
    if (!trackAudible(this.mix, track.mute, track.solo) && !tied) {
      this.release(audioTime)
      return
    }

    const freq = Math.max(20, noteHz(pattern.notes[step], track.tune))
    const decay = decaySeconds(track.decay)
    const peak = 0.70
    osc.type = oscType(track.waveform)
    filter.Q.setTargetAtTime(resonanceQ(track.resonance), audioTime, 0.02)

    osc.frequency.cancelScheduledValues(audioTime)
    if (tied) {
      osc.frequency.setValueAtTime(Math.max(20, this.lastFreq), audioTime)
      osc.frequency.exponentialRampToValueAtTime(freq, audioTime + Math.min(0.07, stepDuration * 0.65))
    } else {
      osc.frequency.setValueAtTime(freq, audioTime)
    }
    this.lastFreq = freq

    const base = cutoffHz(track.cutoff)
    const envPeak = Math.min(7200, base * (1 + (track.envMod / 100) * 7))
    filter.frequency.cancelScheduledValues(audioTime)
    filter.frequency.setValueAtTime(tied ? Math.max(base, envPeak * 0.55) : envPeak, audioTime)
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, base), audioTime + decay)

    if (!tied) {
      amp.gain.cancelScheduledValues(audioTime)
      amp.gain.setValueAtTime(0.0001, audioTime)
      amp.gain.exponentialRampToValueAtTime(peak, audioTime + 0.008)
      amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.18), audioTime + decay)
    } else {
      amp.gain.cancelScheduledValues(audioTime)
      amp.gain.setTargetAtTime(peak * 0.72, audioTime, 0.02)
    }
    this.gated = true
  }

  sampleMeter(): void {
    const analyser = this.bassAnalyser
    const bytes = this.meterBytes
    const muted = !this.mix || !trackAudible(this.mix, this.mix.bass.mute, this.mix.bass.solo)
    let instant = 0
    if (analyser && bytes && this.ctx?.state === "running" && this.playing && !muted) {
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
      instant = Math.min(1, Math.max(rms * 4.4, peak * 1.15)) * METER_SEGMENTS
    }
    const next = instant > this.meter ? instant : Math.max(instant, this.meter - 0.42)
    if (Math.abs(next - this.meter) < 0.02 && next < 0.05) {
      if (this.meter !== 0) {
        this.meter = 0
        this.emitMeter()
      }
      return
    }
    this.meter = next
    this.emitMeter()
  }

  dispose(): void {
    try {
      this.osc?.stop()
    } catch {
      // Oscillator already stopped.
    }
    this.listeners.clear()
    this.ctx = null
    this.bassGain = null
    this.bassAnalyser = null
    this.meterBytes = null
    this.osc = null
    this.filter = null
    this.amp = null
  }

  private applyTone(): void {
    if (!this.track || !this.osc || !this.filter || !this.ctx) return
    const now = this.ctx.currentTime
    this.osc.type = oscType(this.track.waveform)
    this.filter.Q.setTargetAtTime(resonanceQ(this.track.resonance), now, 0.03)
    if (!this.gated) this.filter.frequency.setTargetAtTime(cutoffHz(this.track.cutoff), now, 0.03)
  }

  private applyMix(immediate = false): void {
    if (!this.ctx || !this.bassGain || !this.mix) return
    const audible = this.playing && trackAudible(this.mix, this.mix.bass.mute, this.mix.bass.solo)
    const target = audible ? taperedGain(this.mix.bass.volume) * TRACK_TRIM.bass : 0
    const now = this.ctx.currentTime
    if (immediate) {
      this.bassGain.gain.cancelScheduledValues(now)
      this.bassGain.gain.setValueAtTime(target, now)
      return
    }
    this.bassGain.gain.setTargetAtTime(target, now, GAIN_TAU)
  }

  private release(time: number): void {
    if (!this.amp || !this.gated) {
      this.gated = false
      return
    }
    this.amp.gain.cancelScheduledValues(time)
    this.amp.gain.setTargetAtTime(0.0001, time, 0.03)
    this.gated = false
  }

  private emitMeter(): void {
    const lit = Math.max(0, Math.min(METER_SEGMENTS, Math.round(this.meter)))
    if (lit === this.lastLit) return
    this.lastLit = lit
    for (const listener of this.listeners) listener(lit)
  }
}

export function bassSwingTime(step: number, audioTime: number, stepDuration: number, swing: number): number {
  return audioTime + swingOffset(step, stepDuration, swing)
}

function chance(probability: number): boolean {
  return Math.random() < probability
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

export function randomBassPattern(): SynthPattern {
  const steps = Array.from({ length: STEPS }, () => false)
  const notes = Array.from({ length: STEPS }, () => "C" as Note)
  const ties = Array.from({ length: STEPS - 1 }, () => false)

  steps[0] = true
  notes[0] = "C"
  for (let step = 1; step < STEPS; step += 1) {
    const strong = step % 4 === 0
    steps[step] = strong ? chance(0.72) : chance(0.38)
    notes[step] = chance(0.55) ? "C" : pick(PENTA)
    if (steps[step - 1] && steps[step] && chance(0.28)) ties[step - 1] = true
  }
  if (!steps.some(Boolean)) steps[0] = true
  return { steps, notes, ties }
}
