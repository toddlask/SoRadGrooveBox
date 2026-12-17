import { midiToFreq } from "@/lib/music/harmony"
import { bassCutoffHz, bassDecaySeconds } from "@/lib/music/studio"
import { clamp } from "@/lib/music/timing"
import type { BassTone } from "@/lib/music/types"

export type BassNodes = {
  osc: OscillatorNode
  filter: BiquadFilterNode
  amp: GainNode
  started: boolean
  freq: number
  level: number
}

export function createBass(ctx: BaseAudioContext, dest: AudioNode): BassNodes {
  const osc = ctx.createOscillator()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  osc.type = "sawtooth"
  filter.type = "lowpass"
  filter.frequency.value = 280
  filter.Q.value = 4
  amp.gain.value = 0.0001
  osc.connect(filter)
  filter.connect(amp)
  amp.connect(dest)
  return { osc, filter, amp, started: false, freq: 110, level: 0.0001 }
}

export function soundBass(
  nodes: BassNodes,
  time: number,
  midi: number,
  glide: boolean,
  accent: boolean,
  tone: BassTone,
  glideSeconds: number,
): void {
  const freq = midiToFreq(midi + clamp(Math.round(tone.tune), -12, 12))
  nodes.osc.type = tone.wave
  if (!nodes.started) {
    nodes.osc.frequency.setValueAtTime(Math.max(20, freq), time)
    nodes.osc.start(time)
    nodes.started = true
  }
  const audible = nodes.level > 0.002
  const slide = glide && audible
  const freqParam = nodes.osc.frequency
  freqParam.cancelScheduledValues(time)
  if (slide) {
    freqParam.setValueAtTime(Math.max(20, nodes.freq), time)
    freqParam.linearRampToValueAtTime(freq, time + Math.max(0.02, glideSeconds))
  } else {
    freqParam.setValueAtTime(freq, time)
  }
  nodes.freq = freq

  const base = Math.max(40, bassCutoffHz(tone.cutoff))
  const accentBoost = accent ? 1 + clamp(tone.accent, 0, 100) / 100 : 1
  const peak = Math.min(12000, base * (1 + (clamp(tone.envMod, 0, 100) / 100) * 7 * accentBoost))
  const decay = bassDecaySeconds(tone.decay)
  nodes.filter.Q.cancelScheduledValues(time)
  nodes.filter.Q.setValueAtTime(0.7 + (clamp(tone.resonance, 0, 100) / 100) * 16, time)
  if (!slide) {
    nodes.filter.frequency.cancelScheduledValues(time)
    if (peak > base + 1) {
      nodes.filter.frequency.setValueAtTime(peak, time)
      nodes.filter.frequency.exponentialRampToValueAtTime(base, time + decay)
    } else {
      nodes.filter.frequency.setValueAtTime(base, time)
    }
  }

  if (slide) return
  const level = (accent ? 0.2 : 0.12) * (0.7 + clamp(tone.accent, 0, 100) / 280)
  const amp = nodes.amp.gain
  amp.cancelScheduledValues(time)
  amp.setValueAtTime(0.0001, time)
  amp.exponentialRampToValueAtTime(level, time + 0.004)
  amp.exponentialRampToValueAtTime(Math.max(0.0001, level * 0.4), time + decay)
  nodes.level = Math.max(0.0001, level * 0.4)
}

export function releaseBass(nodes: BassNodes, time: number): void {
  const amp = nodes.amp.gain
  amp.cancelScheduledValues(time)
  amp.setValueAtTime(Math.max(0.0001, nodes.level), time)
  amp.exponentialRampToValueAtTime(0.0001, time + 0.045)
  nodes.level = 0.0001
}

export function stopBass(nodes: BassNodes, time: number): void {
  releaseBass(nodes, time)
  if (!nodes.started) return
  try {
    nodes.osc.stop(time + 0.08)
  } catch {
    // The oscillator can already be stopped.
  }
  nodes.started = false
}
