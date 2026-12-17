import type { DroneState } from "@/lib/music/drone"

const CENTERS = [48, 96, 180, 420, 980, 2100, 5200, 11000]

export type DroneBed = {
  gain: GainNode
  bands: { amp: GainNode; pan: StereoPannerNode }[]
}

export function createDroneBed(ctx: BaseAudioContext, dest: AudioNode, noise: AudioBuffer): DroneBed {
  const gain = ctx.createGain()
  gain.gain.value = 0
  gain.connect(dest)
  const bands = CENTERS.map((frequency, index) => {
    const amp = ctx.createGain()
    amp.gain.value = 0
    const filter = ctx.createBiquadFilter()
    filter.type = index < 2 ? "lowpass" : "bandpass"
    filter.frequency.value = frequency
    filter.Q.value = index < 2 ? 0.7 : 1.4
    const pan = ctx.createStereoPanner()
    if (index < 2) {
      const osc = ctx.createOscillator()
      osc.type = "sine"
      osc.frequency.value = frequency / 2
      const tone = ctx.createGain()
      tone.gain.value = 0.35
      osc.connect(tone)
      tone.connect(filter)
      osc.start(0)
    }
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    const noiseGain = ctx.createGain()
    noiseGain.gain.value = index < 2 ? 0.08 : 0.45
    source.connect(noiseGain)
    noiseGain.connect(filter)
    source.start(0)
    filter.connect(amp)
    amp.connect(pan)
    pan.connect(gain)
    return { amp, pan }
  })
  return { gain, bands }
}

export function applyDroneBed(bed: DroneBed, drone: DroneState, time: number, smooth: boolean): void {
  const master = drone.enabled ? 0.55 : 0
  if (smooth) bed.gain.gain.setTargetAtTime(master, time, 0.08)
  else bed.gain.gain.setValueAtTime(master, time)
  drone.levels.forEach((level, index) => {
    const band = bed.bands[index]
    if (!band) return
    const gain = (level / 100) * 0.8
    const pan = ((index / 7) * 2 - 1) * (drone.width / 100)
    if (smooth) {
      band.amp.gain.setTargetAtTime(gain, time, 0.12)
      band.pan.pan.setTargetAtTime(pan, time, 0.12)
    } else {
      band.amp.gain.setValueAtTime(gain, time)
      band.pan.pan.setValueAtTime(pan, time)
    }
  })
}
