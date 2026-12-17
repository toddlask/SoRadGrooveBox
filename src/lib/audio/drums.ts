export function createNoiseBuffer(ctx: BaseAudioContext, seconds = 1): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds))
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1
  return buffer
}

function stopAt(node: AudioScheduledSourceNode, time: number) {
  try {
    node.stop(time)
  } catch {
    // The source can already have been stopped by a choke.
  }
}

export function triggerKick(ctx: BaseAudioContext, dest: AudioNode, time: number): void {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = "sine"
  osc.frequency.setValueAtTime(178, time)
  osc.frequency.exponentialRampToValueAtTime(46, time + 0.09)
  gain.gain.setValueAtTime(0.0001, time)
  gain.gain.exponentialRampToValueAtTime(0.9, time + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.28)
  osc.connect(gain)
  gain.connect(dest)
  osc.start(time)
  stopAt(osc, time + 0.3)

  const click = ctx.createOscillator()
  const clickGain = ctx.createGain()
  click.type = "square"
  click.frequency.setValueAtTime(960, time)
  clickGain.gain.setValueAtTime(0.16, time)
  clickGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.012)
  click.connect(clickGain)
  clickGain.connect(dest)
  click.start(time)
  stopAt(click, time + 0.02)
}

export function triggerSnare(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  time: number,
): void {
  const noiseSrc = ctx.createBufferSource()
  noiseSrc.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = "bandpass"
  filter.frequency.setValueAtTime(1800, time)
  filter.Q.setValueAtTime(0.7, time)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, time)
  gain.gain.exponentialRampToValueAtTime(0.48, time + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16)
  noiseSrc.connect(filter)
  filter.connect(gain)
  gain.connect(dest)
  noiseSrc.start(time)
  stopAt(noiseSrc, time + 0.18)

  for (const offset of [0.01, 0.022]) {
    const burst = ctx.createBufferSource()
    burst.buffer = noise
    const highpass = ctx.createBiquadFilter()
    highpass.type = "highpass"
    highpass.frequency.setValueAtTime(1400, time)
    const burstGain = ctx.createGain()
    burstGain.gain.setValueAtTime(0.22, time + offset)
    burstGain.gain.exponentialRampToValueAtTime(0.0001, time + offset + 0.028)
    burst.connect(highpass)
    highpass.connect(burstGain)
    burstGain.connect(dest)
    burst.start(time + offset)
    stopAt(burst, time + offset + 0.04)
  }

  const body = ctx.createOscillator()
  const bodyGain = ctx.createGain()
  body.type = "triangle"
  body.frequency.setValueAtTime(188, time)
  bodyGain.gain.setValueAtTime(0.28, time)
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11)
  body.connect(bodyGain)
  bodyGain.connect(dest)
  body.start(time)
  stopAt(body, time + 0.13)
}

export function triggerHat(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  time: number,
  open: boolean,
): GainNode {
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const highpass = ctx.createBiquadFilter()
  highpass.type = "highpass"
  highpass.frequency.setValueAtTime(open ? 6000 : 7800, time)
  const band = ctx.createBiquadFilter()
  band.type = "bandpass"
  band.frequency.setValueAtTime(10000, time)
  band.Q.setValueAtTime(0.55, time)
  const gain = ctx.createGain()
  const decay = open ? 0.36 : 0.04
  const peak = open ? 0.2 : 0.16
  gain.gain.setValueAtTime(0.0001, time)
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.003)
  gain.gain.exponentialRampToValueAtTime(0.0001, time + decay)
  source.connect(highpass)
  highpass.connect(band)
  band.connect(gain)
  gain.connect(dest)
  source.start(time)
  stopAt(source, time + decay + 0.02)
  return gain
}

export function triggerPerc(ctx: BaseAudioContext, dest: AudioNode, time: number): void {
  const carrier = ctx.createOscillator()
  const modulator = ctx.createOscillator()
  const modGain = ctx.createGain()
  const gain = ctx.createGain()
  carrier.type = "sine"
  modulator.type = "sine"
  carrier.frequency.setValueAtTime(330, time)
  modulator.frequency.setValueAtTime(860, time)
  modGain.gain.setValueAtTime(680, time)
  modGain.gain.exponentialRampToValueAtTime(24, time + 0.14)
  gain.gain.setValueAtTime(0.0001, time)
  gain.gain.exponentialRampToValueAtTime(0.3, time + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16)
  modulator.connect(modGain)
  modGain.connect(carrier.frequency)
  carrier.connect(gain)
  gain.connect(dest)
  carrier.start(time)
  modulator.start(time)
  stopAt(carrier, time + 0.18)
  stopAt(modulator, time + 0.18)
}
