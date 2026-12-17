import { midiToFreq } from "@/lib/music/harmony"
import type { SynthParams } from "@/lib/music/types"

export type SynthVoice = {
  osc: OscillatorNode
  sub: OscillatorNode
  filter: BiquadFilterNode
  gain: GainNode
}

const PEAK = 0.18

export function startVoice(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  time: number,
  params: SynthParams,
): SynthVoice {
  const osc = ctx.createOscillator()
  const sub = ctx.createOscillator()
  const subGain = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  const freq = midiToFreq(midi)
  osc.type = params.waveform
  sub.type = "sine"
  osc.frequency.setValueAtTime(freq, time)
  sub.frequency.setValueAtTime(freq / 2, time)
  subGain.gain.setValueAtTime(0.2, time)
  filter.type = "lowpass"
  filter.frequency.setValueAtTime(Math.max(40, params.cutoff), time)
  filter.Q.setValueAtTime(params.resonance, time)
  const attack = Math.max(0.005, params.attack)
  const decay = Math.max(0.01, params.decay)
  const sustain = Math.max(0.0001, PEAK * params.sustain)
  gain.gain.setValueAtTime(0.0001, time)
  gain.gain.exponentialRampToValueAtTime(PEAK, time + attack)
  gain.gain.exponentialRampToValueAtTime(sustain, time + attack + decay)
  osc.connect(filter)
  sub.connect(subGain)
  subGain.connect(filter)
  filter.connect(gain)
  gain.connect(dest)
  osc.start(time)
  sub.start(time)
  return { osc, sub, filter, gain }
}

export function sustainLevel(params: SynthParams): number {
  return Math.max(0.0001, PEAK * params.sustain)
}

export function releaseVoice(
  voice: SynthVoice,
  ctx: BaseAudioContext,
  time: number,
  release: number,
  fallbackLevel: number,
): void {
  const releaseTime = Math.max(0.02, release)
  const gain = voice.gain.gain
  gain.cancelScheduledValues(time)
  const live = Number.isFinite(gain.value) ? gain.value : 0
  const level =
    time <= ctx.currentTime + 0.001 ? Math.max(0.0001, live) : Math.max(0.0001, fallbackLevel)
  gain.setValueAtTime(level, time)
  gain.exponentialRampToValueAtTime(0.0001, time + releaseTime)
  const stop = time + releaseTime + 0.04
  try {
    voice.osc.stop(stop)
    voice.sub.stop(stop)
  } catch {
    // Already stopped.
  }
}

export function retuneVoice(voice: SynthVoice, params: SynthParams, time: number): void {
  voice.osc.type = params.waveform
  voice.filter.frequency.setTargetAtTime(Math.max(40, params.cutoff), time, 0.015)
  voice.filter.Q.setTargetAtTime(params.resonance, time, 0.015)
}
