import { TRACK_PRESETS } from "../src/lib/studio.ts"
import { DRUM_PRESETS, SYNTH_PRESETS, applyDrumPreset, applySynthPreset, createStudio } from "../src/lib/presets.ts"
import { parseProject, serializeProject } from "../src/lib/project.ts"

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function inRange(value, min, max, label) {
  assert(typeof value === "number" && value >= min && value <= max, `${label} out of range: ${value}`)
}

const tracks = ["drums", "bass", "synth1", "synth2"]
const names = tracks.flatMap((track) => TRACK_PRESETS[track])
assert(TRACK_PRESETS.drums.length === 10, "drums should have 10 presets")
assert(TRACK_PRESETS.bass.length === 10, "bass should have 10 presets")
assert(TRACK_PRESETS.synth1.length === 10, "synth1 should have 10 presets")
assert(TRACK_PRESETS.synth2.length === 10, "synth2 should have 10 presets")
assert(names.length === 40, "expected 40 presets")
assert(new Set(names).size === 40, "preset names must be unique")

for (const name of TRACK_PRESETS.drums) {
  const preset = DRUM_PRESETS[name]
  assert(preset, `missing drum preset ${name}`)
  for (const piece of Object.keys(preset)) {
    inRange(preset[piece].level, 0, 100, `${name} ${piece} level`)
    inRange(preset[piece].tune, -12, 12, `${name} ${piece} tune`)
    inRange(preset[piece].decay, 0, 100, `${name} ${piece} decay`)
  }
}

for (const track of ["bass", "synth1", "synth2"]) {
  for (const name of TRACK_PRESETS[track]) {
    const preset = SYNTH_PRESETS[track][name]
    assert(preset, `missing ${track} preset ${name}`)
    inRange(preset.tune, -12, 12, `${name} tune`)
    inRange(preset.cutoff, 0, 100, `${name} cutoff`)
    inRange(preset.resonance, 0, 100, `${name} resonance`)
    inRange(preset.envMod, 0, 100, `${name} envMod`)
    inRange(preset.decay, 0, 100, `${name} decay`)
  }
}

const state = createStudio()
state.drums.patterns.A1.voices.Kick.steps[0] = true
const nextDrums = applyDrumPreset(state.drums, "Dub Chamber")
assert(nextDrums.preset === "Dub Chamber", "drum preset apply failed")
assert(nextDrums.patterns.A1.voices.Kick.steps[0] === true, "drum preset wiped steps")
const nextBass = applySynthPreset("bass", state.bass, "Neon Acid")
assert(nextBass.preset === "Neon Acid" && nextBass.resonance === 88, "bass preset apply failed")

const saved = serializeProject({
  ...state,
  drums: nextDrums,
  bass: nextBass,
})
const loaded = parseProject(JSON.stringify(saved), createStudio())
assert(loaded.drums.preset === "Dub Chamber", "JSON lost drum preset")
assert(loaded.bass.preset === "Neon Acid", "JSON lost bass preset")
assert(loaded.drums.patterns.A1.voices.Kick.steps[0] === true, "JSON lost drum step")

console.log("step10 verification ok")
