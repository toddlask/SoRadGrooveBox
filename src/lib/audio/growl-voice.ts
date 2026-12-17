import { midiToFreq } from "@/lib/music/harmony"
import type { GrowlTone } from "@/lib/music/growl"

export type GrowlNodes = {
  ctx: BaseAudioContext
  osc: OscillatorNode
  shaper: WaveShaperNode
  filter: BiquadFilterNode
  amp: GainNode
  freq: number
  level: number
  drive: number
  bucket: number
}

const tables = new WeakMap<BaseAudioContext, PeriodicWave[]>()

function harmonics(ratio: number): [Float32Array, Float32Array] {
  const samples = 512
  const count = 48
  const wave = new Float32Array(samples)
  for (let index = 0; index < samples; index += 1) {
    const wrapped = (index / samples) * ratio
    wave[index] = 2 * (wrapped - Math.floor(wrapped)) - 1
  }
  const real = new Float32Array(count)
  const imag = new Float32Array(count)
  for (let harmonic = 1; harmonic < count; harmonic += 1) {
    let re = 0
    let im = 0
    for (let index = 0; index < samples; index += 1) {
      const angle = (2 * Math.PI * harmonic * index) / samples
      re += wave[index] * Math.cos(angle)
      im -= wave[index] * Math.sin(angle)
    }
    real[harmonic] = re / samples
    imag[harmonic] = im / samples
  }
  return [real, imag]
}

function waveFor(ctx: BaseAudioContext, sync: number): { wave: PeriodicWave; bucket: number } {
  let table = tables.get(ctx)
  if (!table) {
    table = Array.from({ length: 13 }, (_, index) => {
      const [real, imag] = harmonics(1.35 + index * 0.48)
      return ctx.createPeriodicWave(real, imag)
    })
    tables.set(ctx, table)
  }
  const bucket = Math.min(12, Math.max(0, Math.round((sync / 100) * 12)))
  return { wave: table[bucket] ?? table[0]!, bucket }
}

function curve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 256
  const values = new Float32Array(new ArrayBuffer(samples * 4))
  const drive = 1 + (amount / 100) * 16
  for (let index = 0; index < samples; index += 1) {
    const x = (index / (samples - 1)) * 2 - 1
    values[index] = Math.tanh(x * drive)
  }
  return values
}

export function createGrowl(ctx: BaseAudioContext, dest: AudioNode): GrowlNodes {
  const osc = ctx.createOscillator()
  const shaper = ctx.createWaveShaper()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  const first = waveFor(ctx, 64)
  osc.setPeriodicWave(first.wave)
  shaper.curve = curve(48)
  filter.type = "lowpass"
  filter.frequency.value = 240
  filter.Q.value = 8
  amp.gain.value = 0.0001
  osc.connect(shaper)
  shaper.connect(filter)
  filter.connect(amp)
  amp.connect(dest)
  osc.start()
  return { ctx, osc, shaper, filter, amp, freq: 110, level: 0.0001, drive: 48, bucket: first.bucket }
}

export function soundGrowl(
  nodes: GrowlNodes,
  time: number,
  midi: number,
  glide: boolean,
  accent: boolean,
  tone: GrowlTone,
  glideSeconds: number,
): void {
  const nextWave = waveFor(nodes.ctx, tone.sync)
  if (nextWave.bucket !== nodes.bucket) {
    nodes.osc.setPeriodicWave(nextWave.wave)
    nodes.bucket = nextWave.bucket
  }
  if (tone.drive !== nodes.drive) {
    nodes.shaper.curve = curve(tone.drive)
    nodes.drive = tone.drive
  }
  const freq = Math.max(30, midiToFreq(midi))
  const freqParam = nodes.osc.frequency
  freqParam.cancelScheduledValues(time)
  if (glide && nodes.level > 0.002) {
    freqParam.setValueAtTime(Math.max(30, nodes.freq), time)
    freqParam.linearRampToValueAtTime(freq, time + Math.max(0.02, glideSeconds))
  } else {
    freqParam.setValueAtTime(freq, time)
  }
  nodes.freq = freq

  const base = 80 + (tone.cutoff / 100) * 900
  const sweep = 1 + (tone.growl / 100) * (accent ? 10 : 6.5)
  const peak = Math.min(9000, base * sweep)
  const decay = 0.04 + (tone.decay / 100) * (accent ? 0.22 : 0.4)
  nodes.filter.Q.cancelScheduledValues(time)
  nodes.filter.Q.setValueAtTime(0.8 + (tone.resonance / 100) * 14, time)
  nodes.filter.frequency.cancelScheduledValues(time)
  nodes.filter.frequency.setValueAtTime(peak, time)
  nodes.filter.frequency.exponentialRampToValueAtTime(Math.max(40, base), time + decay)

  if (glide && nodes.level > 0.002) return
  const level = (tone.level / 100) * (accent ? 0.22 : 0.14)
  const amp = nodes.amp.gain
  amp.cancelScheduledValues(time)
  amp.setValueAtTime(0.0001, time)
  amp.exponentialRampToValueAtTime(Math.max(0.0002, level), time + 0.006)
  amp.exponentialRampToValueAtTime(Math.max(0.0001, level * 0.35), time + decay)
  nodes.level = Math.max(0.0001, level * 0.35)
}

export function releaseGrowl(nodes: GrowlNodes, time: number): void {
  const amp = nodes.amp.gain
  amp.cancelScheduledValues(time)
  amp.setValueAtTime(Math.max(0.0001, nodes.level), time)
  amp.exponentialRampToValueAtTime(0.0001, time + 0.05)
  nodes.level = 0.0001
}
