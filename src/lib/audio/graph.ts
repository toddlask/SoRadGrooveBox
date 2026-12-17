import { bassCutoffHz } from "@/lib/music/studio"
import { stepDurationSeconds } from "@/lib/music/timing"
import { MACHINE_IDS, type MachineId, type StudioState } from "@/lib/music/types"

export type Channel = {
  bus: GainNode
  dry: GainNode
  wet: GainNode
  shaper: WaveShaperNode
  filter: BiquadFilterNode
  fader: GainNode
  pan: StereoPannerNode
  send: GainNode
}

export type StudioGraph = {
  master: GainNode
  makeup: GainNode
  compressor: DynamicsCompressorNode
  delay: DelayNode
  feedback: GainNode
  channels: Record<MachineId, Channel>
}

export function distortionCurve(amount: number, shape: number): Float32Array<ArrayBuffer> {
  const samples = 257
  const curve = new Float32Array(new ArrayBuffer(samples * 4))
  const drive = 1 + (amount / 100) * (6 + (shape / 100) * 16)
  const soften = shape / 100
  const norm = Math.tanh(drive)
  for (let index = 0; index < samples; index += 1) {
    const x = (index / (samples - 1)) * 2 - 1
    const hard = Math.max(-1, Math.min(1, x * drive))
    const soft = Math.tanh(x * drive)
    curve[index] = (hard * (1 - soften) + soft * soften) / norm
  }
  return curve
}

function createChannel(ctx: BaseAudioContext, master: GainNode, delay: DelayNode): Channel {
  const bus = ctx.createGain()
  const dry = ctx.createGain()
  const wet = ctx.createGain()
  const shaper = ctx.createWaveShaper()
  shaper.oversample = "2x"
  shaper.curve = distortionCurve(0, 0)
  const filter = ctx.createBiquadFilter()
  filter.type = "lowpass"
  filter.frequency.value = 18000
  filter.Q.value = 0.7
  const fader = ctx.createGain()
  const pan = ctx.createStereoPanner()
  const send = ctx.createGain()
  send.gain.value = 0
  wet.gain.value = 0
  bus.connect(dry)
  bus.connect(wet)
  wet.connect(shaper)
  dry.connect(filter)
  shaper.connect(filter)
  filter.connect(fader)
  fader.connect(pan)
  pan.connect(master)
  fader.connect(send)
  send.connect(delay)
  return { bus, dry, wet, shaper, filter, fader, pan, send }
}

export function createStudioGraph(ctx: BaseAudioContext): StudioGraph {
  const master = ctx.createGain()
  master.gain.value = 0.78
  const compressor = ctx.createDynamicsCompressor()
  compressor.knee.value = 12
  compressor.attack.value = 0.008
  compressor.release.value = 0.2
  const makeup = ctx.createGain()
  const delay = ctx.createDelay(3)
  const tone = ctx.createBiquadFilter()
  tone.type = "lowpass"
  tone.frequency.value = 3200
  const feedback = ctx.createGain()
  feedback.gain.value = 0.35
  const wet = ctx.createGain()
  delay.connect(tone)
  tone.connect(feedback)
  feedback.connect(delay)
  tone.connect(wet)
  wet.connect(master)
  master.connect(compressor)
  compressor.connect(makeup)
  const channels = {} as Record<MachineId, Channel>
  for (const id of MACHINE_IDS) channels[id] = createChannel(ctx, master, delay)
  return { master, makeup, compressor, delay, feedback, channels }
}

/** Snap the mix to the current knobs. Offline renders use this at time zero. */
export function primeMix(graph: StudioGraph, state: StudioState, time: number): void {
  graph.master.gain.setValueAtTime(state.mixer.master / 100, time)
  graph.compressor.threshold.setValueAtTime(-42 + (state.compressor.threshold / 100) * 34, time)
  graph.compressor.ratio.setValueAtTime(1 + (state.compressor.amount / 100) * 7, time)
  graph.makeup.gain.setValueAtTime(1 + (state.compressor.amount / 100) * 0.45, time)
  const seconds = Math.min(2.8, Math.max(0.02, stepDurationSeconds(state.bpm) * state.delay.steps))
  graph.delay.delayTime.setValueAtTime(seconds, time)
  graph.feedback.gain.setValueAtTime((state.delay.feedback / 100) * 0.86, time)
  const curve = distortionCurve(state.distortion.amount, state.distortion.shape)
  for (const id of MACHINE_IDS) {
    const channel = graph.channels[id]
    const strip = state.mixer[id]
    channel.fader.gain.setValueAtTime(strip.on ? strip.level / 100 : 0, time)
    channel.pan.pan.setValueAtTime(strip.pan / 100, time)
    channel.send.gain.setValueAtTime(strip.on ? strip.delay / 100 : 0, time)
    const driven = state.distortion[id]
    channel.dry.gain.setValueAtTime(driven ? 0 : 1, time)
    channel.wet.gain.setValueAtTime(driven ? 1 : 0, time)
    channel.shaper.curve = curve
    if (state.filter.target === id) {
      channel.filter.type = state.filter.mode
      channel.filter.Q.setValueAtTime(0.6 + (state.filter.resonance / 100) * 12, time)
      channel.filter.frequency.setValueAtTime(Math.max(40, bassCutoffHz(state.filter.frequency)), time)
    } else {
      channel.filter.type = "lowpass"
      channel.filter.Q.setValueAtTime(0.7, time)
      channel.filter.frequency.setValueAtTime(18000, time)
    }
  }
}
