import { hitGain } from "@/lib/music/studio"
import { assertNever, type Hit, type KitId, type PunchVoice, type VoiceSetting, type WarmVoice } from "@/lib/music/types"

type VoiceId = WarmVoice | PunchVoice

const PEAK: Record<VoiceId, number> = {
  kick: 0.86,
  snare: 0.42,
  clap: 0.34,
  hat: 0.22,
  openHat: 0.2,
  lowTom: 0.4,
  midTom: 0.34,
  highTom: 0.28,
  rim: 0.28,
  cowbell: 0.18,
  cymbal: 0.16,
  crash: 0.2,
  ride: 0.16,
}

function tuneOf(setting: VoiceSetting): number {
  return 2 ** (setting.tune / 12)
}

function decayOf(setting: VoiceSetting): number {
  return 0.45 + setting.decay / 100
}

function stopAt(node: AudioScheduledSourceNode, time: number): void {
  try {
    node.stop(time)
  } catch {
    // A choke can stop a source that already ended.
  }
}

function noiseBurst(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  time: number,
  duration: number,
  peak: number,
  frequency: number,
  type: BiquadFilterType,
): GainNode {
  const source = ctx.createBufferSource()
  source.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.frequency.setValueAtTime(Math.max(40, frequency), time)
  filter.Q.setValueAtTime(0.7, time)
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0.0001, time)
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), time + 0.002)
  amp.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.01, duration))
  source.connect(filter)
  filter.connect(amp)
  amp.connect(dest)
  source.start(time)
  stopAt(source, time + duration + 0.03)
  return amp
}

function pitched(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  type: OscillatorType,
  from: number,
  to: number,
  peak: number,
  duration: number,
): void {
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.type = type
  const startHz = Math.max(30, from)
  const endHz = Math.max(30, to)
  osc.frequency.setValueAtTime(startHz, time)
  if (Math.abs(startHz - endHz) > 0.5) {
    osc.frequency.exponentialRampToValueAtTime(endHz, time + Math.max(0.02, duration * 0.45))
  }
  amp.gain.setValueAtTime(0.0001, time)
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), time + 0.004)
  amp.gain.exponentialRampToValueAtTime(0.0001, time + duration)
  osc.connect(amp)
  amp.connect(dest)
  osc.start(time)
  stopAt(osc, time + duration + 0.02)
}

function kick(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  peak: number,
  tune: number,
  decay: number,
  punch: boolean,
): void {
  const start = (punch ? 188 : 128) * tune
  const end = (punch ? 46 : 40) * tune
  const body = (punch ? 0.18 : 0.4) * decay
  pitched(ctx, dest, time, "sine", start, end, peak, body)
  const click = ctx.createOscillator()
  const amp = ctx.createGain()
  click.type = punch ? "square" : "triangle"
  click.frequency.setValueAtTime((punch ? 1450 : 620) * tune, time)
  amp.gain.setValueAtTime(peak * (punch ? 0.22 : 0.08), time)
  amp.gain.exponentialRampToValueAtTime(0.0001, time + (punch ? 0.008 : 0.016))
  click.connect(amp)
  amp.connect(dest)
  click.start(time)
  stopAt(click, time + 0.03)
}

function snare(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  time: number,
  peak: number,
  tune: number,
  decay: number,
  punch: boolean,
): void {
  const length = (punch ? 0.12 : 0.2) * decay
  pitched(ctx, dest, time, "triangle", (punch ? 196 : 168) * tune, (punch ? 140 : 120) * tune, peak * 0.45, length)
  noiseBurst(ctx, dest, noise, time, length, peak * 0.7, punch ? 2200 : 1400, "highpass")
  if (punch) noiseBurst(ctx, dest, noise, time + 0.008, 0.04, peak * 0.35, 4500, "highpass")
}

function clap(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  time: number,
  peak: number,
  decay: number,
  punch: boolean,
): void {
  const offsets = punch ? [0, 0.009, 0.018] : [0, 0.014, 0.028]
  for (const offset of offsets) {
    noiseBurst(
      ctx,
      dest,
      noise,
      time + offset,
      (punch ? 0.09 : 0.14) * decay,
      peak * (offset === 0 ? 0.55 : 0.8),
      punch ? 1800 : 1100,
      "bandpass",
    )
  }
}

function hat(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  time: number,
  peak: number,
  decay: number,
  open: boolean,
  punch: boolean,
): GainNode {
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const highpass = ctx.createBiquadFilter()
  highpass.type = "highpass"
  highpass.frequency.setValueAtTime(punch ? (open ? 6200 : 7800) : open ? 4800 : 6400, time)
  const amp = ctx.createGain()
  const length = (open ? (punch ? 0.28 : 0.42) : punch ? 0.035 : 0.05) * decay
  amp.gain.setValueAtTime(0.0001, time)
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), time + 0.002)
  amp.gain.exponentialRampToValueAtTime(0.0001, time + length)
  source.connect(highpass)
  highpass.connect(amp)
  amp.connect(dest)
  source.start(time)
  stopAt(source, time + length + 0.04)
  return amp
}

function tom(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  peak: number,
  tune: number,
  decay: number,
  base: number,
  punch: boolean,
): void {
  const length = (punch ? 0.22 : 0.36) * decay
  pitched(ctx, dest, time, "sine", base * 1.8 * tune, base * tune, peak, length)
}

function rim(ctx: BaseAudioContext, dest: AudioNode, time: number, peak: number, tune: number, punch: boolean): void {
  pitched(ctx, dest, time, "square", (punch ? 740 : 420) * tune, (punch ? 520 : 280) * tune, peak * 0.45, punch ? 0.04 : 0.07)
  pitched(ctx, dest, time, "triangle", 1850 * tune, 1400 * tune, peak * 0.35, 0.02)
}

function cowbell(ctx: BaseAudioContext, dest: AudioNode, time: number, peak: number, tune: number, decay: number): void {
  pitched(ctx, dest, time, "square", 540 * tune, 540 * tune, peak * 0.55, 0.18 * decay)
  pitched(ctx, dest, time, "square", 800 * tune, 800 * tune, peak * 0.4, 0.14 * decay)
}

function metallic(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  time: number,
  peak: number,
  decay: number,
  length: number,
  frequency: number,
): void {
  noiseBurst(ctx, dest, noise, time, length * decay, peak, frequency, "highpass")
  pitched(ctx, dest, time, "square", frequency, frequency * 0.5, peak * 0.15, Math.min(0.4, length) * decay)
}

export function triggerVoice(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  time: number,
  kind: KitId,
  voice: VoiceId,
  hit: Exclude<Hit, "off">,
  accent: boolean,
  setting: VoiceSetting,
): GainNode | null {
  const amount = (setting.level / 100) * hitGain(hit, accent, kind) * PEAK[voice]
  if (amount < 0.001) return null
  const tune = tuneOf(setting)
  const decay = decayOf(setting)
  const punch = kind === "punch"
  switch (voice) {
    case "kick":
      kick(ctx, dest, time, amount, tune, decay, punch)
      return null
    case "snare":
      snare(ctx, dest, noise, time, amount, tune, decay, punch)
      return null
    case "clap":
      clap(ctx, dest, noise, time, amount, decay, punch)
      return null
    case "hat":
      return hat(ctx, dest, noise, time, amount, decay, false, punch)
    case "openHat":
      return hat(ctx, dest, noise, time, amount, decay, true, punch)
    case "lowTom":
      tom(ctx, dest, time, amount, tune, decay, punch ? 92 : 78, punch)
      return null
    case "midTom":
      tom(ctx, dest, time, amount, tune, decay, punch ? 138 : 118, punch)
      return null
    case "highTom":
      tom(ctx, dest, time, amount, tune, decay, punch ? 196 : 168, punch)
      return null
    case "rim":
      rim(ctx, dest, time, amount, tune, punch)
      return null
    case "cowbell":
      cowbell(ctx, dest, time, amount, tune, decay)
      return null
    case "cymbal":
      metallic(ctx, dest, noise, time, amount, decay, 1.1, 5200)
      return null
    case "crash":
      metallic(ctx, dest, noise, time, amount, decay, 1.35, 6800)
      return null
    case "ride":
      metallic(ctx, dest, noise, time, amount * 0.8, decay, 0.45, 6100)
      return null
    default:
      return assertNever(voice)
  }
}

export function createNoiseBuffer(ctx: BaseAudioContext, seconds = 2): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds))
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1
  return buffer
}

export function chokeGain(node: GainNode | null, time: number): void {
  if (!node) return
  node.gain.cancelScheduledValues(time)
  node.gain.setValueAtTime(0.0001, time)
}
