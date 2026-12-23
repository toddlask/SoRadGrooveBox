import { TRACK_TRIM, taperedGain } from "../src/lib/audio/mix.ts"
import { createStudio } from "../src/lib/presets.ts"
import { readFileSync } from "node:fs"

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

assert(taperedGain(0) === 0, "0 should map to 0")
assert(Math.abs(taperedGain(50) - 0.25) < 1e-9, "50 should map to 0.25")
assert(Math.abs(taperedGain(70) - 0.49) < 1e-9, "70 should map to 0.49")
assert(taperedGain(100) === 1, "100 should map to 1")
assert(taperedGain(70, true) === 0, "mute should silence")

let previous = -1
for (let volume = 0; volume <= 100; volume += 1) {
  const gain = taperedGain(volume)
  assert(gain >= previous, "taper must be monotonic")
  previous = gain
}

assert(TRACK_TRIM.drums > TRACK_TRIM.bass, "drums trim should lead the mix")
assert(TRACK_TRIM.bass > TRACK_TRIM.synth1, "bass should sit above synth I")
assert(TRACK_TRIM.synth1 > TRACK_TRIM.synth2, "synth II should sit behind synth I")

const studio = createStudio()
assert(studio.drums.volume === 84, "default drums volume")
assert(studio.bass.volume === 76, "default bass volume")
assert(studio.synth1.volume === 68, "default synth I volume")
assert(studio.synth2.volume === 56, "default synth II volume")

const wav = readFileSync(new URL("../src/lib/wav.ts", import.meta.url), "utf8")
assert(wav.includes("taperedGain(state.volume, state.muted)"), "WAV master gain must use shared taper")
assert(!wav.includes("volume / 100"), "WAV should not use linear volume mapping")

console.log("step12 verification ok")
