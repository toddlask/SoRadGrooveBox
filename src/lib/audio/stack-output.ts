import { bassCutoffHz } from "@/lib/music/studio"
import { midiToFreq } from "@/lib/music/harmony"
import type { StackTone } from "@/lib/music/stack"
import { STACK_FILTERS, OSC_WAVES } from "@/lib/music/stack"

const WAVE_INDEX: Record<(typeof OSC_WAVES)[number], number> = {
  saw: 0,
  square: 1,
  triangle: 2,
  noise: 3,
}

export async function createStackNode(ctx: BaseAudioContext): Promise<AudioWorkletNode> {
  await ctx.audioWorklet.addModule("/stack-voice.js")
  return new AudioWorkletNode(ctx, "stack-voice", {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  })
}

function setParam(node: AudioWorkletNode, name: string, value: number, time: number, smooth: boolean): void {
  const param = node.parameters.get(name)
  if (!param) return
  if (smooth) param.setTargetAtTime(value, time, 0.03)
  else param.setValueAtTime(value, time)
}

export function applyStackTone(node: AudioWorkletNode, tone: StackTone, time: number, smooth: boolean): void {
  const mode = STACK_FILTERS.indexOf(tone.filterMode)
  setParam(node, "wave1", WAVE_INDEX[tone.wave1], time, smooth)
  setParam(node, "wave2", WAVE_INDEX[tone.wave2], time, smooth)
  setParam(node, "detune", tone.detune, time, smooth)
  setParam(node, "mix", tone.mix / 100, time, smooth)
  setParam(node, "sync", tone.sync / 100, time, smooth)
  setParam(node, "xmod", tone.xmod / 100, time, smooth)
  setParam(node, "cutoff", bassCutoffHz(tone.cutoff), time, smooth)
  setParam(node, "q", 0.35 + (tone.resonance / 100) * 5, time, smooth)
  setParam(node, "mode", mode < 0 ? 0 : mode, time, smooth)
  setParam(node, "fenv", tone.filterEnv / 100, time, smooth)
  setParam(node, "penv", tone.pitchEnv / 50, time, smooth)
  setParam(node, "attack", 0.004 + (tone.attack / 100) * 0.5, time, smooth)
  setParam(node, "decay", 0.02 + (tone.decay / 100) * 1.2, time, smooth)
  setParam(node, "sustain", tone.sustain / 100, time, smooth)
  setParam(node, "release", 0.02 + (tone.release / 100) * 1.6, time, smooth)
  setParam(node, "fdecay", 0.02 + (tone.filterDecay / 100) * 1.2, time, smooth)
  setParam(node, "pdecay", 0.02 + (tone.pitchDecay / 100) * 0.8, time, smooth)
  setParam(node, "lfoRate", 0.08 + (tone.lfoRate / 100) * 8, time, smooth)
  setParam(node, "lfoDepth", tone.lfoDepth / 100, time, smooth)
  setParam(node, "drift", tone.drift / 100, time, smooth)
  setParam(node, "level", tone.level / 100, time, smooth)
}

export function setStackVoice(
  node: AudioWorkletNode,
  voice: number,
  frequency: number,
  gate: boolean,
  time: number,
  glide: number,
): void {
  const freq = node.parameters.get(`f${voice}`)
  const gateParam = node.parameters.get(`g${voice}`)
  if (!freq || !gateParam) return
  if (glide > 0) freq.linearRampToValueAtTime(Math.max(20, frequency), time + glide)
  else freq.setValueAtTime(Math.max(20, frequency), time)
  gateParam.setValueAtTime(gate ? 1 : 0, time)
}

export function silenceStack(node: AudioWorkletNode | null, time: number): void {
  if (!node) return
  for (let voice = 0; voice < 8; voice += 1) node.parameters.get(`g${voice}`)?.setValueAtTime(0, time)
}

export function stackFrequency(midi: number, voice: number, voices: number, drift: number): number {
  const spread = (voice - (voices - 1) / 2) * (drift / 100) * 0.8
  return midiToFreq(midi) * 2 ** (spread / 12)
}
