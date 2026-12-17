class StackVoice extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const shared = [
      ["wave1", 0, 0, 3],
      ["wave2", 1, 0, 3],
      ["detune", 7, -24, 24],
      ["mix", 0.35, 0, 1],
      ["sync", 0, 0, 1],
      ["xmod", 0, 0, 1],
      ["cutoff", 900, 40, 14000],
      ["q", 1, 0.2, 8],
      ["mode", 0, 0, 2],
      ["fenv", 0.4, 0, 1],
      ["penv", 0, -2, 2],
      ["attack", 0.02, 0.001, 2],
      ["decay", 0.25, 0.01, 3],
      ["sustain", 0.55, 0, 1],
      ["release", 0.3, 0.01, 4],
      ["fdecay", 0.3, 0.01, 3],
      ["pdecay", 0.2, 0.01, 2],
      ["lfoRate", 2, 0.05, 12],
      ["lfoDepth", 0, 0, 1],
      ["drift", 0.2, 0, 1],
      ["level", 0.5, 0, 1],
      ["accent", 0, 0, 1],
    ]
    const list = shared.map(([name, defaultValue, minValue, maxValue]) => ({
      name,
      defaultValue,
      minValue,
      maxValue,
      automationRate: "k-rate",
    }))
    for (let voice = 0; voice < 8; voice += 1) {
      list.push({ name: `f${voice}`, defaultValue: 110, minValue: 20, maxValue: 8000, automationRate: "k-rate" })
      list.push({ name: `g${voice}`, defaultValue: 0, minValue: 0, maxValue: 1, automationRate: "k-rate" })
    }
    return list
  }

  constructor() {
    super()
    const voices = 8
    this.p1 = new Float64Array(voices)
    this.p2 = new Float64Array(voices)
    this.amp = new Float64Array(voices)
    this.fEnv = new Float64Array(voices)
    this.pEnv = new Float64Array(voices)
    this.held = new Uint8Array(voices)
    this.attacking = new Uint8Array(voices)
    this.lp = new Float64Array(voices)
    this.bp = new Float64Array(voices)
    this.wander = new Float64Array(voices)
    this.scatter = Float64Array.from({ length: voices }, (_, index) => Math.sin((index + 1) * 2.399) )
    this.lfo = 0
  }

  process(_inputs, outputs, parameters) {
    const left = outputs[0]?.[0]
    const right = outputs[0]?.[1] ?? left
    if (!left || !right) return true
    const read = (name, index) => {
      const values = parameters[name]
      if (!values || values.length === 0) return 0
      return values.length === 1 ? values[0] : values[Math.min(index, values.length - 1)]
    }
    const wave1 = read("wave1", 0)
    const wave2 = read("wave2", 0)
    const detune = read("detune", 0)
    const mix = read("mix", 0)
    const sync = read("sync", 0)
    const xmod = read("xmod", 0)
    const cutoff = read("cutoff", 0)
    const q = read("q", 0)
    const mode = read("mode", 0)
    const filterAmount = read("fenv", 0)
    const pitchAmount = read("penv", 0)
    const attack = read("attack", 0)
    const decay = read("decay", 0)
    const sustain = read("sustain", 0)
    const release = read("release", 0)
    const filterDecay = read("fdecay", 0)
    const pitchDecay = read("pdecay", 0)
    const lfoRate = read("lfoRate", 0)
    const lfoDepth = read("lfoDepth", 0)
    const drift = read("drift", 0)
    const level = read("level", 0)
    const accent = read("accent", 0)
    const frames = left.length
    for (let index = 0; index < frames; index += 1) {
      this.lfo += lfoRate / sampleRate
      const lfo = Math.sin(this.lfo * Math.PI * 2)
      let mixL = 0
      let mixR = 0
      for (let voice = 0; voice < 8; voice += 1) {
        const gate = read(`g${voice}`, index) > 0.5
        if (gate && this.held[voice] === 0) {
          this.held[voice] = 1
          this.attacking[voice] = 1
          this.amp[voice] = 0
          this.pEnv[voice] = 1
          this.fEnv[voice] = 0.35 + accent * 0.65
        }
        if (!gate) this.held[voice] = 0
        let goal = 0
        let seconds = release
        if (gate && this.attacking[voice] === 1) {
          goal = 1
          seconds = attack
          if (this.amp[voice] > 0.97) this.attacking[voice] = 0
        } else if (gate) {
          goal = sustain
          seconds = decay
        }
        const follow = 1 - Math.exp(-1 / (sampleRate * Math.max(0.001, seconds)))
        this.amp[voice] += (goal - this.amp[voice]) * follow
        this.pEnv[voice] += (0 - this.pEnv[voice]) * (1 - Math.exp(-1 / (sampleRate * Math.max(0.01, pitchDecay))))
        this.fEnv[voice] += (0 - this.fEnv[voice]) * (1 - Math.exp(-1 / (sampleRate * Math.max(0.01, filterDecay))))
        if (this.amp[voice] < 0.0008 && !gate) continue
        this.wander[voice] += 0.00025
        const base = read(`f${voice}`, index)
        const wander = 1 + Math.sin(this.wander[voice] + voice) * drift * this.scatter[voice] * 0.02
        const pitched = base * wander * 2 ** (this.pEnv[voice] * pitchAmount + lfo * lfoDepth * 0.15)
        const inc1 = Math.max(0, pitched) / sampleRate
        this.p1[voice] += inc1
        if (this.p1[voice] >= 1) {
          this.p1[voice] -= Math.floor(this.p1[voice])
          if (sync > 0.001) this.p2[voice] *= 1 - sync
        }
        const first = waveSample(this.p1[voice], wave1)
        const inc2 = (pitched * 2 ** (detune / 12) * (1 + xmod * first)) / sampleRate
        this.p2[voice] += inc2
        if (this.p2[voice] >= 1) this.p2[voice] -= Math.floor(this.p2[voice])
        if (this.p2[voice] < 0) this.p2[voice] = 0
        const second = waveSample(this.p2[voice], wave2)
        const raw = (first * (1 - mix) + second * mix) * this.amp[voice]
        const cut = Math.min(14000, Math.max(40, cutoff * (1 + this.fEnv[voice] * filterAmount * 7)))
        const freq = 2 * Math.sin(Math.min(0.45, (Math.PI * cut) / sampleRate))
        this.lp[voice] += freq * this.bp[voice]
        this.bp[voice] += freq * (raw - this.lp[voice] - q * this.bp[voice])
        const high = raw - this.lp[voice] - this.bp[voice]
        const filtered = mode < 0.5 ? this.lp[voice] : mode < 1.5 ? high : this.bp[voice]
        const side = (voice / 7) * 2 - 1
        mixL += filtered * (1 - side * 0.3)
        mixR += filtered * (1 + side * 0.3)
      }
      left[index] = mixL * level * 0.16
      right[index] = mixR * level * 0.16
    }
    return true
  }
}

function waveSample(phase, wave) {
  const kind = wave | 0
  if (kind === 1) return phase < 0.5 ? 1 : -1
  if (kind === 2) return phase < 0.5 ? phase * 4 - 1 : 3 - phase * 4
  if (kind === 3) return Math.random() * 2 - 1
  return phase * 2 - 1
}

registerProcessor("stack-voice", StackVoice)
