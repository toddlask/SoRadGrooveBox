function toInt16(samples: Float32Array): Int16Array {
  const pcm = new Int16Array(samples.length)
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index] ?? 0))
    pcm[index] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
  }
  return pcm
}

type EncoderCtor = (new (channels: number, sampleRate: number, kbps: number) => {
  encodeBuffer(left: Int16Array, right?: Int16Array): Uint8Array
  flush(): Uint8Array
})

let encoderCtor: EncoderCtor | null = null

async function loadEncoder(): Promise<EncoderCtor> {
  if (encoderCtor) return encoderCtor
  // Static import breaks under the CJS test runner because the package only
  // exposes the encoder on its ESM entry.
  const mod = await import("@breezystack/lamejs")
  encoderCtor = mod.Mp3Encoder
  return encoderCtor
}

/** Constant-bitrate stereo MP3. `left` and `right` are the same length. */
export async function encodeMp3(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  kbps = 128,
): Promise<Uint8Array> {
  const Encoder = await loadEncoder()
  const encoder = new Encoder(2, sampleRate, kbps)
  const block = 1152
  const chunks: Uint8Array[] = []
  let size = 0
  const push = (part: Uint8Array) => {
    if (part.length === 0) return
    chunks.push(part)
    size += part.length
  }
  for (let offset = 0; offset < left.length; offset += block) {
    push(encoder.encodeBuffer(toInt16(left.subarray(offset, offset + block)), toInt16(right.subarray(offset, offset + block))))
  }
  push(encoder.flush())
  const output = new Uint8Array(size)
  let cursor = 0
  for (const chunk of chunks) {
    output.set(chunk, cursor)
    cursor += chunk.length
  }
  return output
}

export function mp3FrameCount(bytes: Uint8Array): number {
  let count = 0
  for (let index = 0; index < bytes.length - 1; index += 1) {
    if (bytes[index] === 0xff && ((bytes[index + 1] ?? 0) & 0xe0) === 0xe0) count += 1
  }
  return count
}
