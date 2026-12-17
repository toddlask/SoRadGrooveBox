import { midiToFreq } from "@/lib/music/harmony"
import type { GuitarTone } from "@/lib/music/guitar"

export type GuitarNodes = {
  osc: OscillatorNode
  shaper: WaveShaperNode
  flangeDepth: GainNode
  phaseDepth: GainNode
  echo: DelayNode
  echoSend: GainNode
  echoFeedback: GainNode
  amp: GainNode
  freq: number
  level: number
  drive: number
}

function curve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 256
  const values = new Float32Array(new ArrayBuffer(samples * 4))
  const drive = 1 + (amount / 100) * 14
  for (let index = 0; index < samples; index += 1) {
    const x = (index / (samples - 1)) * 2 - 1
    values[index] = Math.tanh(x * drive)
  }
  return values
}

export function createGuitar(ctx: BaseAudioContext, dest: AudioNode): GuitarNodes {
  const osc = ctx.createOscillator()
  const shaper = ctx.createWaveShaper()
  const bright = ctx.createBiquadFilter()
  const dry = ctx.createGain()
  const flange = ctx.createDelay(0.02)
  const flangeWet = ctx.createGain()
  const flangeLfo = ctx.createOscillator()
  const flangeDepth = ctx.createGain()
  const phaseA = ctx.createBiquadFilter()
  const phaseB = ctx.createBiquadFilter()
  const phaseLfo = ctx.createOscillator()
  const phaseDepth = ctx.createGain()
  const amp = ctx.createGain()
  const echo = ctx.createDelay(0.5)
  const echoSend = ctx.createGain()
  const echoFeedback = ctx.createGain()

  osc.type = "sawtooth"
  shaper.curve = curve(58)
  bright.type = "lowpass"
  bright.frequency.value = 2800
  bright.Q.value = 0.7
  dry.gain.value = 0.72
  flange.delayTime.value = 0.004
  flangeWet.gain.value = 0.55
  flangeLfo.frequency.value = 0.35
  flangeDepth.gain.value = 0.0015
  phaseA.type = "allpass"
  phaseB.type = "allpass"
  phaseA.frequency.value = 900
  phaseB.frequency.value = 1400
  phaseLfo.frequency.value = 0.22
  phaseDepth.gain.value = 500
  amp.gain.value = 0.0001
  echo.delayTime.value = 0.16
  echoSend.gain.value = 0.2
  echoFeedback.gain.value = 0.28

  osc.connect(shaper)
  shaper.connect(bright)
  bright.connect(dry)
  dry.connect(phaseA)
  bright.connect(flange)
  flange.connect(flangeWet)
  flangeWet.connect(phaseA)
  phaseA.connect(phaseB)
  phaseB.connect(amp)
  amp.connect(dest)
  amp.connect(echoSend)
  echoSend.connect(echo)
  echo.connect(echoFeedback)
  echoFeedback.connect(echo)
  echo.connect(dest)
  flangeLfo.connect(flangeDepth)
  flangeDepth.connect(flange.delayTime)
  phaseLfo.connect(phaseDepth)
  phaseDepth.connect(phaseA.frequency)
  phaseDepth.connect(phaseB.frequency)
  osc.start()
  flangeLfo.start()
  phaseLfo.start()
  return { osc, shaper, flangeDepth, phaseDepth, echo, echoSend, echoFeedback, amp, freq: 220, level: 0.0001, drive: 58 }
}

export function applyGuitar(nodes: GuitarNodes, tone: GuitarTone, time: number): void {
  if (tone.drive !== nodes.drive) {
    nodes.shaper.curve = curve(tone.drive)
    nodes.drive = tone.drive
  }
  nodes.flangeDepth.gain.setTargetAtTime(0.0004 + (tone.flange / 100) * 0.0026, time, 0.04)
  nodes.phaseDepth.gain.setTargetAtTime(80 + (tone.phase / 100) * 1600, time, 0.04)
  nodes.echo.delayTime.setTargetAtTime(0.08 + (tone.delay / 100) * 0.22, time, 0.05)
  nodes.echoSend.gain.setTargetAtTime((tone.delay / 100) * 0.45, time, 0.04)
  nodes.echoFeedback.gain.setTargetAtTime((tone.delay / 100) * 0.42, time, 0.04)
}

export function soundGuitar(
  nodes: GuitarNodes,
  time: number,
  midi: number,
  glide: boolean,
  accent: boolean,
  tone: GuitarTone,
  glideSeconds: number,
): void {
  applyGuitar(nodes, tone, time)
  const freq = Math.max(40, midiToFreq(midi))
  const freqParam = nodes.osc.frequency
  freqParam.cancelScheduledValues(time)
  const decay = 0.06 + (tone.decay / 100) * 0.5
  if (glide && nodes.level > 0.002) {
    freqParam.setValueAtTime(Math.max(40, nodes.freq), time)
    freqParam.exponentialRampToValueAtTime(freq, time + Math.max(0.02, glideSeconds))
  } else {
    const semis = (tone.dive / 100) * (accent ? 12 : 5)
    const floor = Math.max(40, freq * 2 ** (-semis / 12))
    freqParam.setValueAtTime(freq, time)
    if (floor < freq - 1) freqParam.exponentialRampToValueAtTime(floor, time + decay)
  }
  nodes.freq = freq
  if (glide && nodes.level > 0.002) return
  const level = (tone.level / 100) * (accent ? 0.2 : 0.13)
  const amp = nodes.amp.gain
  amp.cancelScheduledValues(time)
  amp.setValueAtTime(0.0001, time)
  amp.exponentialRampToValueAtTime(Math.max(0.0002, level), time + 0.004)
  amp.exponentialRampToValueAtTime(0.0001, time + decay)
  nodes.level = Math.max(0.0001, level * 0.2)
}

export function releaseGuitar(nodes: GuitarNodes, time: number): void {
  const amp = nodes.amp.gain
  amp.cancelScheduledValues(time)
  amp.setValueAtTime(Math.max(0.0001, nodes.level), time)
  amp.exponentialRampToValueAtTime(0.0001, time + 0.04)
  nodes.level = 0.0001
}
