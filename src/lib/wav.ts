import { BassVoice, bassSwingTime } from "@/lib/audio/bass"
import { DrumKit, swingOffset } from "@/lib/audio/drums"
import { sixteenthDuration } from "@/lib/audio/engine"
import { taperedGain } from "@/lib/audio/mix"
import { Synth1Voice, synth1SwingTime } from "@/lib/audio/synth1"
import { Synth2Voice, synth2SwingTime } from "@/lib/audio/synth2"
import { STEPS, type StudioState } from "@/lib/studio"

const SAMPLE_RATE = 44100
const BARS = 4
const TAIL_S = 0.45
const FADE_S = 0.08

export type PcmBuffer = {
  numberOfChannels: number
  sampleRate: number
  length: number
  getChannelData: (channel: number) => Float32Array
}

function writeString(view: DataView, offset: number, value: string): void {
  for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i))
}

function clampSample(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(-1, Math.min(1, value))
}

export function encodeWav(buffer: PcmBuffer): Uint8Array<ArrayBuffer> {
  const channels = Math.max(1, buffer.numberOfChannels)
  const frames = buffer.length
  const dataBytes = frames * channels * 2
  const out = new Uint8Array(new ArrayBuffer(44 + dataBytes))
  const view = new DataView(out.buffer)
  writeString(view, 0, "RIFF")
  view.setUint32(4, 36 + dataBytes, true)
  writeString(view, 8, "WAVE")
  writeString(view, 12, "fmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * channels * 2, true)
  view.setUint16(32, channels * 2, true)
  view.setUint16(34, 16, true)
  writeString(view, 36, "data")
  view.setUint32(40, dataBytes, true)

  const planes = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel))
  let offset = 44
  for (let i = 0; i < frames; i += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = clampSample(planes[channel][i] ?? 0)
      view.setInt16(offset, sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff), true)
      offset += 2
    }
  }
  return out
}

export function wavFilename(state: StudioState): string {
  return `sorad-groovebox-${state.bpm}bpm.wav`
}

export async function renderWav(state: StudioState): Promise<Uint8Array<ArrayBuffer>> {
  const step = sixteenthDuration(state.bpm)
  const duration = BARS * STEPS * step + TAIL_S
  const frames = Math.ceil(duration * SAMPLE_RATE)
  const ctx = new OfflineAudioContext(2, frames, SAMPLE_RATE)
  const masterGain = ctx.createGain()
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -3
  limiter.knee.value = 6
  limiter.ratio.value = 12
  limiter.attack.value = 0.003
  limiter.release.value = 0.12
  masterGain.connect(limiter)
  limiter.connect(ctx.destination)
  masterGain.gain.setValueAtTime(taperedGain(state.volume, state.muted), 0)

  const drums = new DrumKit()
  const bass = new BassVoice()
  const synth1 = new Synth1Voice()
  const synth2 = new Synth2Voice()
  drums.attach(ctx, masterGain)
  bass.attach(ctx, masterGain)
  synth1.attach(ctx, masterGain)
  synth2.attach(ctx, masterGain)
  drums.setState(state)
  bass.setState(state)
  synth1.setState(state)
  synth2.setState(state)
  drums.setPlaying(true)
  bass.setPlaying(true)
  synth1.setPlaying(true)
  synth2.setPlaying(true)

  const totalSteps = BARS * STEPS
  for (let index = 0; index < totalSteps; index += 1) {
    const stepIndex = index % STEPS
    const time = index * step
    drums.trigger(stepIndex, time + swingOffset(stepIndex, step, state.drums.swing))
    bass.trigger(stepIndex, bassSwingTime(stepIndex, time, step, state.bass.swing), step)
    synth1.trigger(stepIndex, synth1SwingTime(stepIndex, time, step, state.synth1.swing), step)
    synth2.trigger(stepIndex, synth2SwingTime(stepIndex, time, step, state.synth2.swing), step)
  }

  masterGain.gain.setValueAtTime(taperedGain(state.volume, state.muted), Math.max(0, duration - FADE_S))
  masterGain.gain.linearRampToValueAtTime(0.0001, duration)

  const rendered = await ctx.startRendering()
  drums.dispose()
  bass.dispose()
  synth1.dispose()
  synth2.dispose()
  return encodeWav(rendered)
}
