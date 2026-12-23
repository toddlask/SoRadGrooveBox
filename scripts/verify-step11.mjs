import { encodeWav } from "../src/lib/wav.ts"

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const left = Float32Array.from([0, 0.5, 1.4, Number.NaN])
const right = Float32Array.from([-0.25, -1.7, 0.125, 0])
const wav = encodeWav({
  numberOfChannels: 2,
  sampleRate: 44100,
  length: 4,
  getChannelData: (channel) => (channel === 0 ? left : right),
})

const text = Buffer.from(wav.buffer).toString("latin1")
assert(text.startsWith("RIFF"), "missing RIFF")
assert(text.slice(8, 12) === "WAVE", "missing WAVE")
assert(text.slice(12, 16) === "fmt ", "missing fmt")
assert(text.slice(36, 40) === "data", "missing data")

const view = new DataView(wav.buffer)
assert(view.getUint32(4, true) === 36 + 16, "RIFF size mismatch")
assert(view.getUint16(20, true) === 1, "PCM format expected")
assert(view.getUint16(22, true) === 2, "stereo expected")
assert(view.getUint32(24, true) === 44100, "sample rate mismatch")
assert(view.getUint16(34, true) === 16, "16-bit expected")
assert(view.getUint32(40, true) === 16, "data size mismatch")
assert(wav.byteLength === 60, "exact byte size mismatch")

const samples = []
for (let offset = 44; offset < wav.byteLength; offset += 2) samples.push(view.getInt16(offset, true))
assert(samples.every((sample) => Number.isFinite(sample)), "NaN sample encoded")
assert(samples[4] === 32767, "positive clip not clamped")
assert(samples[3] === -32768, "negative clip not clamped")
assert(samples[6] === 0, "NaN should encode as silence")

console.log("step11 verification ok")
