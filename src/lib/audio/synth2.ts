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

export type Synth2MeterListener = (lit: number) => void

const GAIN_TAU = 0.01
const METER_SEGMENTS = 16
const C3 = 130.8127826502993
const DETUNE = 2 ** (14 / 1200)
const PENTA: Note[] = ["C", "D#", "F", "G", "A#"]

function trackAudible(state: StudioState, mute: boolean, solo: boolean): boolean {
  if (mute) return false
  const anySolo = state.drums.solo || state.bass.solo || state.synth1.solo || state.synth2.solo
  return !anySolo || solo
}

function noteHz(note: Note, tune: number): number {
  return C3 * 2 ** ((NOTES.indexOf(note) + tune) / 12)
}

function cutoffHz(cutoff: number): number {
  const t = Math.max(0, Math.min(100, cutoff)) / 100
  return 120 * 2 ** (t * 4.8)
}

function resonanceQ(resonance: number): number {
  return 0.6 + (Math.max(0, Math.min(100, resonance)) / 100) * 8
}

function decaySeconds(decay: number): number {
  return 0.12 + (Math.max(0, Math.min(100, decay)) / 100) * 1.3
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
    curve[i] = Math.tanh(x * 1.1)
  }
  shaper.curve = curve
  shaper.oversample = "2x"
  return shaper
}

export class Synth2Voice {
  private ctx: BaseAudioContext | null = null
  private synth2Gain: GainNode | null = null
  private synth2Analyser: AnalyserNode | null = null
  private meterBytes: Uint8Array<ArrayBuffer> | null = null
  private oscA: OscillatorNode | null = null
  private oscB: OscillatorNode | null = null
  private sub: OscillatorNode | null = null
  private filter: BiquadFilterNode | null = null
  private amp: GainNode | null = null
  private mix: StudioState | null = null
  private track: SynthTrack | null = null
  private playing = false
  private gated = false
  private lastFreq = C3
  private lastStep = -1
  private meter = 0
  private lastLit = -1
  private listeners = new Set<Synth2MeterListener>()

  attach(ctx: BaseAudioContext, masterGain: GainNode): void {
    if (this.ctx === ctx && this.synth2Gain) return
    const synth2Gain = ctx.createGain()
    const synth2Analyser = ctx.createAnalyser()
    const oscA = ctx.createOscillator()
    const oscB = ctx.createOscillator()
    const sub = ctx.createOscillator()
    const mix = ctx.createGain()
    const subGain = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    const amp = ctx.createGain()
    const saturator = makeSaturator(ctx)
    synth2Analyser.fftSize = 256
    synth2Analyser.smoothingTimeConstant = 0.35
    filter.type = "lowpass"
    mix.gain.value = 0.42
    subGain.gain.value = 0.28
    amp.gain.value = 0.0001
    oscA.type = "sawtooth"
    oscB.type = "sawtooth"
    sub.type = "sine"
    oscA.frequency.value = C3
    oscB.frequency.value = C3 * DETUNE
    sub.frequency.value = C3 / 2
    oscA.connect(mix)
    oscB.connect(mix)
    sub.connect(subGain)
    mix.connect(filter)
    subGain.connect(filter)
    filter.connect(amp)
    amp.connect(saturator)
    saturator.connect(synth2Gain)
    synth2Gain.connect(synth2Analyser)
    synth2Analyser.connect(masterGain)
    oscA.start()
    oscB.start()
    sub.start()
    this.ctx = ctx
    this.synth2Gain = synth2Gain
    this.synth2Analyser = synth2Analyser
    this.meterBytes = new Uint8Array(synth2Analyser.fftSize)
    this.oscA = oscA
    this.oscB = oscB
    this.sub = sub
    this.filter = filter
    this.amp = amp
    this.applyMix(true)
    this.applyTone()
  }

  setState(state: StudioState): void {
    this.mix = state
    this.track = state.synth2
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

  subscribeMeter(listener: Synth2MeterListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  trigger(step: number, audioTime: number, stepDuration: number): void {
    const track = this.track
    const oscA = this.oscA
    const oscB = this.oscB
    const sub = this.sub
    const filter = this.filter
    const amp = this.amp
    if (!track || !oscA || !oscB || !sub || !filter || !amp || !this.mix || !this.playing) return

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
    const type = oscType(track.waveform)
    oscA.type = type
    oscB.type = type
    filter.Q.setTargetAtTime(resonanceQ(track.resonance), audioTime, 0.03)
    this.glide(oscA, freq, tied, audioTime, stepDuration, 1)
    this.glide(oscB, freq * DETUNE, tied, audioTime, stepDuration, DETUNE)
    this.glide(sub, freq / 2, tied, audioTime, stepDuration, 0.5)
    this.lastFreq = freq

    const base = cutoffHz(track.cutoff)
    const envPeak = Math.min(6400, base * (1 + (track.envMod / 100) * 4.5))
    filter.frequency.cancelScheduledValues(audioTime)
    filter.frequency.setValueAtTime(tied ? Math.max(base, envPeak * 0.45) : envPeak, audioTime)
    filter.frequency.exponentialRampToValueAtTime(Math.max(70, base), audioTime + decay)

    amp.gain.cancelScheduledValues(audioTime)
    if (!tied) {
      amp.gain.setValueAtTime(0.0001, audioTime)
      amp.gain.exponentialRampToValueAtTime(peak, audioTime + 0.04)
      amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.28), audioTime + decay)
    } else {
      amp.gain.setTargetAtTime(peak * 0.78, audioTime, 0.04)
    }
    this.gated = true
  }

  sampleMeter(): void {
    const analyser = this.synth2Analyser
    const bytes = this.meterBytes
    const muted = !this.mix || !trackAudible(this.mix, this.mix.synth2.mute, this.mix.synth2.solo)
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
      instant = Math.min(1, Math.max(rms * 4.2, peak * 1.1)) * METER_SEGMENTS
    }
    const next = instant > this.meter ? instant : Math.max(instant, this.meter - 0.38)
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
      this.oscA?.stop()
      this.oscB?.stop()
      this.sub?.stop()
    } catch {
      // Oscillators already stopped.
    }
    this.listeners.clear()
    this.ctx = null
    this.synth2Gain = null
    this.synth2Analyser = null
    this.meterBytes = null
    this.oscA = null
    this.oscB = null
    this.sub = null
    this.filter = null
    this.amp = null
  }

  private glide(
    osc: OscillatorNode,
    freq: number,
    tied: boolean,
    audioTime: number,
    stepDuration: number,
    ratio: number,
  ): void {
    osc.frequency.cancelScheduledValues(audioTime)
    if (tied) {
      osc.frequency.setValueAtTime(Math.max(20, this.lastFreq * ratio), audioTime)
      osc.frequency.exponentialRampToValueAtTime(freq, audioTime + Math.min(0.12, stepDuration * 0.8))
      return
    }
    osc.frequency.setValueAtTime(freq, audioTime)
  }

  private applyTone(): void {
    if (!this.track || !this.oscA || !this.oscB || !this.filter || !this.ctx) return
    const now = this.ctx.currentTime
    const type = oscType(this.track.waveform)
    this.oscA.type = type
    this.oscB.type = type
    this.filter.Q.setTargetAtTime(resonanceQ(this.track.resonance), now, 0.04)
    if (!this.gated) this.filter.frequency.setTargetAtTime(cutoffHz(this.track.cutoff), now, 0.04)
  }

  private applyMix(immediate = false): void {
    if (!this.ctx || !this.synth2Gain || !this.mix) return
    const audible = this.playing && trackAudible(this.mix, this.mix.synth2.mute, this.mix.synth2.solo)
    const target = audible ? taperedGain(this.mix.synth2.volume) * TRACK_TRIM.synth2 : 0
    const now = this.ctx.currentTime
    if (immediate) {
      this.synth2Gain.gain.cancelScheduledValues(now)
      this.synth2Gain.gain.setValueAtTime(target, now)
      return
    }
    this.synth2Gain.gain.setTargetAtTime(target, now, GAIN_TAU)
  }

  private release(time: number): void {
    if (!this.amp || !this.gated) {
      this.gated = false
      return
    }
    this.amp.gain.cancelScheduledValues(time)
    this.amp.gain.setTargetAtTime(0.0001, time, 0.06)
    this.gated = false
  }

  private emitMeter(): void {
    const lit = Math.max(0, Math.min(METER_SEGMENTS, Math.round(this.meter)))
    if (lit === this.lastLit) return
    this.lastLit = lit
    for (const listener of this.listeners) listener(lit)
  }
}

export function synth2SwingTime(step: number, audioTime: number, stepDuration: number, swing: number): number {
  return audioTime + swingOffset(step, stepDuration, swing)
}

function chance(probability: number): boolean {
  return Math.random() < probability
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

export function randomSynth2Pattern(): SynthPattern {
  const steps = Array.from({ length: STEPS }, () => false)
  const notes = Array.from({ length: STEPS }, () => "C" as Note)
  const ties = Array.from({ length: STEPS - 1 }, () => false)
  const hits = [0, 3, 6, 8, 11, 14]

  for (const step of hits) {
    steps[step] = chance(step % 8 === 0 ? 0.85 : 0.45)
    notes[step] = step % 8 === 0 ? pick(["C", "G", "A#"] as const) : pick(PENTA)
  }
  for (let step = 1; step < STEPS; step += 1) {
    if (steps[step - 1] && steps[step] && chance(0.4)) ties[step - 1] = true
  }
  if (!steps.some(Boolean)) {
    steps[0] = true
    notes[0] = "C"
    steps[8] = true
    notes[8] = "G"
    ties[7] = true
  }
  return { steps, notes, ties }
}
