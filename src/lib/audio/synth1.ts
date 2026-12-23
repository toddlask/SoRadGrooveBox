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

export type Synth1MeterListener = (lit: number) => void

const GAIN_TAU = 0.01
const METER_SEGMENTS = 16
const C4 = 261.6255653005986
const DETUNE = 2 ** (8 / 1200)
const PENTA: Note[] = ["C", "D#", "F", "G", "A#"]

function trackAudible(state: StudioState, mute: boolean, solo: boolean): boolean {
  if (mute) return false
  const anySolo = state.drums.solo || state.bass.solo || state.synth1.solo || state.synth2.solo
  return !anySolo || solo
}

function noteHz(note: Note, tune: number): number {
  return C4 * 2 ** ((NOTES.indexOf(note) + tune) / 12)
}

function cutoffHz(cutoff: number): number {
  const t = Math.max(0, Math.min(100, cutoff)) / 100
  return 180 * 2 ** (t * 5.4)
}

function resonanceQ(resonance: number): number {
  return 0.7 + (Math.max(0, Math.min(100, resonance)) / 100) * 10
}

function decaySeconds(decay: number): number {
  return 0.04 + (Math.max(0, Math.min(100, decay)) / 100) * 0.7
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
    curve[i] = Math.tanh(x * 1.2)
  }
  shaper.curve = curve
  shaper.oversample = "2x"
  return shaper
}

export class Synth1Voice {
  private ctx: BaseAudioContext | null = null
  private synth1Gain: GainNode | null = null
  private synth1Analyser: AnalyserNode | null = null
  private meterBytes: Uint8Array<ArrayBuffer> | null = null
  private oscA: OscillatorNode | null = null
  private oscB: OscillatorNode | null = null
  private filter: BiquadFilterNode | null = null
  private amp: GainNode | null = null
  private mix: StudioState | null = null
  private track: SynthTrack | null = null
  private playing = false
  private gated = false
  private lastFreq = C4
  private lastStep = -1
  private meter = 0
  private lastLit = -1
  private listeners = new Set<Synth1MeterListener>()

  attach(ctx: BaseAudioContext, masterGain: GainNode): void {
    if (this.ctx === ctx && this.synth1Gain) return
    const synth1Gain = ctx.createGain()
    const synth1Analyser = ctx.createAnalyser()
    const oscA = ctx.createOscillator()
    const oscB = ctx.createOscillator()
    const mix = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    const amp = ctx.createGain()
    const saturator = makeSaturator(ctx)
    synth1Analyser.fftSize = 256
    synth1Analyser.smoothingTimeConstant = 0.3
    filter.type = "lowpass"
    mix.gain.value = 0.5
    amp.gain.value = 0.0001
    oscA.type = "sawtooth"
    oscB.type = "sawtooth"
    oscA.frequency.value = C4
    oscB.frequency.value = C4 * DETUNE
    oscA.connect(mix)
    oscB.connect(mix)
    mix.connect(filter)
    filter.connect(amp)
    amp.connect(saturator)
    saturator.connect(synth1Gain)
    synth1Gain.connect(synth1Analyser)
    synth1Analyser.connect(masterGain)
    oscA.start()
    oscB.start()
    this.ctx = ctx
    this.synth1Gain = synth1Gain
    this.synth1Analyser = synth1Analyser
    this.meterBytes = new Uint8Array(synth1Analyser.fftSize)
    this.oscA = oscA
    this.oscB = oscB
    this.filter = filter
    this.amp = amp
    this.applyMix(true)
    this.applyTone()
  }

  setState(state: StudioState): void {
    this.mix = state
    this.track = state.synth1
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

  subscribeMeter(listener: Synth1MeterListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  trigger(step: number, audioTime: number, stepDuration: number): void {
    const track = this.track
    const oscA = this.oscA
    const oscB = this.oscB
    const filter = this.filter
    const amp = this.amp
    if (!track || !oscA || !oscB || !filter || !amp || !this.mix || !this.playing) return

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
    filter.Q.setTargetAtTime(resonanceQ(track.resonance), audioTime, 0.02)
    this.glide(oscA, freq, tied, audioTime, stepDuration)
    this.glide(oscB, freq * DETUNE, tied, audioTime, stepDuration)
    this.lastFreq = freq

    const base = cutoffHz(track.cutoff)
    const envPeak = Math.min(9000, base * (1 + (track.envMod / 100) * 6))
    filter.frequency.cancelScheduledValues(audioTime)
    filter.frequency.setValueAtTime(tied ? Math.max(base, envPeak * 0.5) : envPeak, audioTime)
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, base), audioTime + decay)

    amp.gain.cancelScheduledValues(audioTime)
    if (!tied) {
      amp.gain.setValueAtTime(0.0001, audioTime)
      amp.gain.exponentialRampToValueAtTime(peak, audioTime + 0.01)
      amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.2), audioTime + decay)
    } else {
      amp.gain.setTargetAtTime(peak * 0.7, audioTime, 0.02)
    }
    this.gated = true
  }

  sampleMeter(): void {
    const analyser = this.synth1Analyser
    const bytes = this.meterBytes
    const muted = !this.mix || !trackAudible(this.mix, this.mix.synth1.mute, this.mix.synth1.solo)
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
      this.oscA?.stop()
      this.oscB?.stop()
    } catch {
      // Oscillators already stopped.
    }
    this.listeners.clear()
    this.ctx = null
    this.synth1Gain = null
    this.synth1Analyser = null
    this.meterBytes = null
    this.oscA = null
    this.oscB = null
    this.filter = null
    this.amp = null
  }

  private glide(
    osc: OscillatorNode,
    freq: number,
    tied: boolean,
    audioTime: number,
    stepDuration: number,
  ): void {
    osc.frequency.cancelScheduledValues(audioTime)
    if (tied) {
      const from = Math.max(20, osc === this.oscB ? this.lastFreq * DETUNE : this.lastFreq)
      osc.frequency.setValueAtTime(from, audioTime)
      osc.frequency.exponentialRampToValueAtTime(freq, audioTime + Math.min(0.08, stepDuration * 0.7))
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
    this.filter.Q.setTargetAtTime(resonanceQ(this.track.resonance), now, 0.03)
    if (!this.gated) this.filter.frequency.setTargetAtTime(cutoffHz(this.track.cutoff), now, 0.03)
  }

  private applyMix(immediate = false): void {
    if (!this.ctx || !this.synth1Gain || !this.mix) return
    const audible = this.playing && trackAudible(this.mix, this.mix.synth1.mute, this.mix.synth1.solo)
    const target = audible ? taperedGain(this.mix.synth1.volume) * TRACK_TRIM.synth1 : 0
    const now = this.ctx.currentTime
    if (immediate) {
      this.synth1Gain.gain.cancelScheduledValues(now)
      this.synth1Gain.gain.setValueAtTime(target, now)
      return
    }
    this.synth1Gain.gain.setTargetAtTime(target, now, GAIN_TAU)
  }

  private release(time: number): void {
    if (!this.amp || !this.gated) {
      this.gated = false
      return
    }
    this.amp.gain.cancelScheduledValues(time)
    this.amp.gain.setTargetAtTime(0.0001, time, 0.035)
    this.gated = false
  }

  private emitMeter(): void {
    const lit = Math.max(0, Math.min(METER_SEGMENTS, Math.round(this.meter)))
    if (lit === this.lastLit) return
    this.lastLit = lit
    for (const listener of this.listeners) listener(lit)
  }
}

export function synth1SwingTime(step: number, audioTime: number, stepDuration: number, swing: number): number {
  return audioTime + swingOffset(step, stepDuration, swing)
}

function chance(probability: number): boolean {
  return Math.random() < probability
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

export function randomSynth1Pattern(): SynthPattern {
  const steps = Array.from({ length: STEPS }, () => false)
  const notes = Array.from({ length: STEPS }, () => "C" as Note)
  const ties = Array.from({ length: STEPS - 1 }, () => false)
  const motif: Note[] = ["C", "D#", "G", "A#", "G", "F", "D#", "C"]

  for (let step = 0; step < STEPS; step += 1) {
    const strong = step % 4 === 0
    steps[step] = strong ? chance(0.8) : chance(0.42)
    notes[step] = chance(0.35) ? pick(PENTA) : motif[step % motif.length]
    if (step > 0 && steps[step - 1] && steps[step] && chance(0.22)) ties[step - 1] = true
  }
  if (!steps.some(Boolean)) {
    steps[0] = true
    notes[0] = "C"
  }
  return { steps, notes, ties }
}
