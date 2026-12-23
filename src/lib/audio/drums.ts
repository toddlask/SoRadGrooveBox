import { TRACK_TRIM, taperedGain } from "@/lib/audio/mix"
import { KIT_PIECES, STEPS, type DrumPattern, type DrumTrack, type KitPiece, type StudioState } from "@/lib/studio"

export type DrumMeterListener = (lit: number) => void

const GAIN_TAU = 0.01
const METER_SEGMENTS = 16
const CHOKE_S = 0.018

type VoiceNodes = {
  stop: (time: number) => void
}

function tuneRatio(tune: number): number {
  return 2 ** (tune / 12)
}

function decaySeconds(decay: number, min: number, max: number): number {
  return min + (Math.max(0, Math.min(100, decay)) / 100) * (max - min)
}

function levelGain(level: number, accent: boolean): number {
  const base = Math.max(0, Math.min(100, level)) / 100
  return (accent ? Math.min(1, base * 1.38) : base) * 0.70
}

function trackAudible(state: StudioState, mute: boolean, solo: boolean): boolean {
  if (mute) return false
  const anySolo = state.drums.solo || state.bass.solo || state.synth1.solo || state.synth2.solo
  return !anySolo || solo
}

export function swingOffset(step: number, stepDuration: number, swing: number): number {
  if (step % 2 === 0) return 0
  return stepDuration * (Math.max(0, Math.min(100, swing)) / 100) * 0.5
}

export class DrumKit {
  private ctx: BaseAudioContext | null = null
  private drumsGain: GainNode | null = null
  private drumsAnalyser: AnalyserNode | null = null
  private meterBytes: Uint8Array<ArrayBuffer> | null = null
  private noise: AudioBuffer | null = null
  private track: DrumTrack | null = null
  private mix: StudioState | null = null
  private playing = false
  private meter = 0
  private lastLit = -1
  private openHat: VoiceNodes | null = null
  private listeners = new Set<DrumMeterListener>()

  attach(ctx: BaseAudioContext, masterGain: GainNode): void {
    if (this.ctx === ctx && this.drumsGain) return
    const drumsGain = ctx.createGain()
    const drumsAnalyser = ctx.createAnalyser()
    drumsAnalyser.fftSize = 256
    drumsAnalyser.smoothingTimeConstant = 0.3
    drumsGain.connect(drumsAnalyser)
    drumsAnalyser.connect(masterGain)
    this.ctx = ctx
    this.drumsGain = drumsGain
    this.drumsAnalyser = drumsAnalyser
    this.meterBytes = new Uint8Array(drumsAnalyser.fftSize)
    this.noise = makeNoise(ctx)
    this.applyMix(true)
  }

  setState(state: StudioState): void {
    this.mix = state
    this.track = state.drums
    this.applyMix()
  }

  setPlaying(playing: boolean): void {
    this.playing = playing
    this.applyMix()
  }

  subscribeMeter(listener: DrumMeterListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  trigger(step: number, audioTime: number): void {
    const ctx = this.ctx
    const dest = this.drumsGain
    const track = this.track
    const noise = this.noise
    if (!ctx || !dest || !track || !noise || !this.mix || !this.playing) return
    if (!trackAudible(this.mix, track.mute, track.solo)) return

    const voices = track.patterns[track.pattern].voices
    for (const piece of KIT_PIECES) {
      const voice = voices[piece]
      if (!voice.steps[step]) continue
      this.playVoice(piece, voice.level, voice.tune, voice.decay, voice.accents[step], audioTime, dest, noise)
    }
  }

  sampleMeter(): void {
    const analyser = this.drumsAnalyser
    const bytes = this.meterBytes
    const muted = !this.mix || !trackAudible(this.mix, this.mix.drums.mute, this.mix.drums.solo)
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
      instant = Math.min(1, Math.max(rms * 4.6, peak * 1.2)) * METER_SEGMENTS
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
    this.listeners.clear()
    this.openHat = null
    this.ctx = null
    this.drumsGain = null
    this.drumsAnalyser = null
    this.meterBytes = null
    this.noise = null
  }

  private applyMix(immediate = false): void {
    if (!this.ctx || !this.drumsGain || !this.mix) return
    const audible = this.playing && trackAudible(this.mix, this.mix.drums.mute, this.mix.drums.solo)
    const target = audible ? taperedGain(this.mix.drums.volume) * TRACK_TRIM.drums : 0
    const now = this.ctx.currentTime
    if (immediate) {
      this.drumsGain.gain.cancelScheduledValues(now)
      this.drumsGain.gain.setValueAtTime(target, now)
      return
    }
    this.drumsGain.gain.setTargetAtTime(target, now, GAIN_TAU)
  }

  private playVoice(
    piece: KitPiece,
    level: number,
    tune: number,
    decay: number,
    accent: boolean,
    time: number,
    dest: GainNode,
    noise: AudioBuffer,
  ): void {
    const ctx = this.ctx
    if (!ctx) return
    const peak = levelGain(level, accent)
    const ratio = tuneRatio(tune)
    switch (piece) {
      case "Kick":
        this.playKick(ctx, dest, time, peak, ratio, decay, accent)
        return
      case "Snare":
        this.playSnare(ctx, dest, noise, time, peak, ratio, decay, accent)
        return
      case "Clap":
        this.playClap(ctx, dest, noise, time, peak, ratio, decay, accent)
        return
      case "CH":
        this.chokeOpenHat(time)
        this.playHat(ctx, dest, noise, time, peak, ratio, decay, accent, false)
        return
      case "OH":
        this.openHat = this.playHat(ctx, dest, noise, time, peak, ratio, decay, accent, true)
        return
      case "Rim":
        this.playRim(ctx, dest, time, peak, ratio, decay, accent)
        return
      case "Tom":
        this.playTom(ctx, dest, time, peak, ratio, decay, accent)
        return
      case "Crash":
        this.playCrash(ctx, dest, noise, time, peak, ratio, decay, accent)
        return
      default: {
        const exhaustive: never = piece
        return exhaustive
      }
    }
  }

  private playKick(
    ctx: BaseAudioContext,
    dest: GainNode,
    time: number,
    peak: number,
    ratio: number,
    decay: number,
    accent: boolean,
  ): void {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const length = decaySeconds(decay, 0.12, 0.55)
    osc.type = "sine"
    osc.frequency.setValueAtTime(148 * ratio, time)
    osc.frequency.exponentialRampToValueAtTime(42 * ratio, time + 0.07)
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(Math.min(0.70, peak * (accent ? 1.05 : 0.95)), time + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length)
    osc.connect(gain)
    gain.connect(dest)
    osc.start(time)
    osc.stop(time + length + 0.02)
    osc.onended = () => {
      osc.disconnect()
      gain.disconnect()
    }
  }

  private playSnare(
    ctx: BaseAudioContext,
    dest: GainNode,
    noise: AudioBuffer,
    time: number,
    peak: number,
    ratio: number,
    decay: number,
    accent: boolean,
  ): void {
    const length = decaySeconds(decay, 0.08, 0.32)
    const tone = ctx.createOscillator()
    const toneGain = ctx.createGain()
    tone.type = "triangle"
    tone.frequency.setValueAtTime(196 * ratio, time)
    tone.frequency.exponentialRampToValueAtTime(148 * ratio, time + 0.05)
    toneGain.gain.setValueAtTime(0.0001, time)
    toneGain.gain.exponentialRampToValueAtTime(peak * 0.42, time + 0.003)
    toneGain.gain.exponentialRampToValueAtTime(0.0001, time + length * 0.7)
    tone.connect(toneGain)
    toneGain.connect(dest)
    tone.start(time)
    tone.stop(time + length)

    this.playNoise(ctx, dest, noise, time, peak * (accent ? 0.95 : 0.78), length, 1800 * ratio, accent ? 0.9 : 0.7)
    tone.onended = () => {
      tone.disconnect()
      toneGain.disconnect()
    }
  }

  private playClap(
    ctx: BaseAudioContext,
    dest: GainNode,
    noise: AudioBuffer,
    time: number,
    peak: number,
    ratio: number,
    decay: number,
    accent: boolean,
  ): void {
    const length = decaySeconds(decay, 0.09, 0.28)
    const bursts = [0, 0.012, 0.023]
    for (const offset of bursts) {
      this.playNoise(ctx, dest, noise, time + offset, peak * 0.55, 0.03, 1400 * ratio, 0.85)
    }
    this.playNoise(ctx, dest, noise, time + 0.028, peak * (accent ? 0.9 : 0.72), length, 1200 * ratio, 0.6)
  }

  private playHat(
    ctx: BaseAudioContext,
    dest: GainNode,
    noise: AudioBuffer,
    time: number,
    peak: number,
    ratio: number,
    decay: number,
    accent: boolean,
    open: boolean,
  ): VoiceNodes {
    const length = open ? decaySeconds(decay, 0.12, 0.55) : decaySeconds(decay, 0.025, 0.09)
    return this.playNoise(
      ctx,
      dest,
      noise,
      time,
      peak * (open ? 0.55 : 0.42) * (accent ? 1.15 : 1),
      length,
      (open ? 6200 : 7800) * ratio * (accent ? 1.08 : 1),
      0.95,
      true,
    )
  }

  private playRim(
    ctx: BaseAudioContext,
    dest: GainNode,
    time: number,
    peak: number,
    ratio: number,
    decay: number,
    accent: boolean,
  ): void {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const length = decaySeconds(decay, 0.03, 0.12)
    osc.type = "square"
    osc.frequency.setValueAtTime(820 * ratio, time)
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(peak * (accent ? 0.38 : 0.28), time + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length)
    osc.connect(gain)
    gain.connect(dest)
    osc.start(time)
    osc.stop(time + length + 0.01)
    osc.onended = () => {
      osc.disconnect()
      gain.disconnect()
    }
  }

  private playTom(
    ctx: BaseAudioContext,
    dest: GainNode,
    time: number,
    peak: number,
    ratio: number,
    decay: number,
    accent: boolean,
  ): void {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const length = decaySeconds(decay, 0.12, 0.42)
    osc.type = "sine"
    osc.frequency.setValueAtTime(168 * ratio, time)
    osc.frequency.exponentialRampToValueAtTime(92 * ratio, time + 0.09)
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(peak * (accent ? 0.9 : 0.75), time + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length)
    osc.connect(gain)
    gain.connect(dest)
    osc.start(time)
    osc.stop(time + length + 0.02)
    osc.onended = () => {
      osc.disconnect()
      gain.disconnect()
    }
  }

  private playCrash(
    ctx: BaseAudioContext,
    dest: GainNode,
    noise: AudioBuffer,
    time: number,
    peak: number,
    ratio: number,
    decay: number,
    accent: boolean,
  ): void {
    const length = decaySeconds(decay, 0.35, 1.4)
    this.playNoise(ctx, dest, noise, time, peak * (accent ? 0.62 : 0.5), length, 4800 * ratio, 0.55, true)
  }

  private playNoise(
    ctx: BaseAudioContext,
    dest: GainNode,
    noise: AudioBuffer,
    time: number,
    peak: number,
    length: number,
    cutoff: number,
    q: number,
    highpass = false,
  ): VoiceNodes {
    const src = ctx.createBufferSource()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    src.buffer = noise
    filter.type = highpass ? "highpass" : "bandpass"
    filter.frequency.setValueAtTime(Math.max(80, cutoff), time)
    filter.Q.setValueAtTime(q, time)
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(dest)
    src.start(time)
    src.stop(time + length + 0.02)
    src.onended = () => {
      src.disconnect()
      filter.disconnect()
      gain.disconnect()
    }
    return {
      stop: (when) => {
        try {
          gain.gain.cancelScheduledValues(when)
          gain.gain.setTargetAtTime(0.0001, when, CHOKE_S)
          src.stop(when + 0.05)
        } catch {
          // Voice already ended.
        }
      },
    }
  }

  private chokeOpenHat(time: number): void {
    this.openHat?.stop(time)
    this.openHat = null
  }

  private emitMeter(): void {
    const lit = Math.max(0, Math.min(METER_SEGMENTS, Math.round(this.meter)))
    if (lit === this.lastLit) return
    this.lastLit = lit
    for (const listener of this.listeners) listener(lit)
  }
}

function makeNoise(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
  return buffer
}

function chance(probability: number): boolean {
  return Math.random() < probability
}

export function randomDrumPattern(current?: DrumPattern): DrumPattern {
  const voices = {} as DrumPattern["voices"]
  for (const piece of KIT_PIECES) {
    const previous = current?.voices[piece]
    voices[piece] = {
      steps: Array.from({ length: STEPS }, () => false),
      accents: Array.from({ length: STEPS }, () => false),
      level: previous?.level ?? 70,
      tune: previous?.tune ?? 0,
      decay: previous?.decay ?? 50,
    }
  }

  const kick = voices.Kick
  const snare = voices.Snare
  const clap = voices.Clap
  const ch = voices.CH
  const oh = voices.OH
  const rim = voices.Rim
  const tom = voices.Tom
  const crash = voices.Crash

  kick.steps[0] = true
  kick.accents[0] = true
  if (chance(0.7)) kick.steps[8] = true
  if (chance(0.45)) kick.steps[10] = true
  if (chance(0.3)) kick.steps[6] = true
  if (chance(0.25)) kick.steps[14] = true

  snare.steps[4] = true
  snare.steps[12] = true
  snare.accents[4] = true
  snare.accents[12] = true
  if (chance(0.35)) snare.steps[15] = true

  if (chance(0.55)) {
    clap.steps[4] = true
    clap.steps[12] = true
  }

  for (let step = 0; step < STEPS; step += 1) {
    ch.steps[step] = step % 2 === 0 ? chance(0.85) : chance(0.28)
    if (ch.steps[step] && step % 4 === 0) ch.accents[step] = chance(0.4)
  }

  for (const step of [2, 6, 10, 14]) {
    if (!ch.steps[step] && chance(0.35)) oh.steps[step] = true
  }

  if (chance(0.3)) rim.steps[chance(0.5) ? 3 : 11] = true
  if (chance(0.28)) {
    tom.steps[13] = true
    tom.steps[14] = chance(0.6)
  }
  if (chance(0.35)) {
    crash.steps[0] = true
    crash.accents[0] = true
  }

  return { voices }
}
