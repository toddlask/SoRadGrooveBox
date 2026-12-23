import { createStudio } from "../src/lib/presets.ts"
import { applyGlobalPreset } from "../src/lib/presets.ts"
import { parseProject, serializeProject } from "../src/lib/project.ts"
import { exportMidi } from "../src/lib/midi.ts"

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const loaded = applyGlobalPreset(createStudio(), "Neon Trance 04")
const json = JSON.stringify(serializeProject(loaded))
const roundTrip = parseProject(json, createStudio())
assert(roundTrip.bpm === loaded.bpm, "tempo mismatch")
assert(roundTrip.preset === "Neon Trance 04", "preset mismatch")
assert(roundTrip.drums.patterns.A1.voices.Kick.steps[0] === true, "drum step mismatch")
assert(roundTrip.bass.patterns.A1.steps.some(Boolean), "bass pattern missing")
assert(roundTrip.synth1.patterns.A1.notes[0] === loaded.synth1.patterns.A1.notes[0], "synth1 note mismatch")
assert(roundTrip.synth2.waveform === loaded.synth2.waveform, "synth2 wave mismatch")

let rejected = false
try {
  parseProject("{nope", createStudio())
} catch (error) {
  rejected = error instanceof Error && error.message.includes("JSON")
}
assert(rejected, "malformed JSON should be rejected")

const tied = createStudio()
tied.bass.patterns.A1.steps = Array.from({ length: 16 }, (_, i) => i === 0 || i === 1)
tied.bass.patterns.A1.notes = Array.from({ length: 16 }, () => "C")
tied.bass.patterns.A1.ties = Array.from({ length: 15 }, (_, i) => i === 0)
tied.bass.swing = 0
const midi = exportMidi(tied)
const text = Buffer.from(midi).toString("latin1")
assert(text.startsWith("MThd"), "missing MThd")
assert(midi[9] === 1, "SMF type 1 expected")
assert(midi[11] === 5, "expected 5 tracks")
const trackCount = text.split("MTrk").length - 1
assert(trackCount === 5, `expected 5 MTrk chunks, got ${trackCount}`)
assert(text.includes("Drums") && text.includes("Bass") && text.includes("Synth I") && text.includes("Synth II"), "missing track names")
assert(midi.includes(0x51), "missing tempo meta")

function findBassNoteOnOff(bytes) {
  const ons = []
  const offs = []
  for (let i = 0; i < bytes.length - 2; i += 1) {
    if (bytes[i] === 0x90 && bytes[i + 1] === 36) ons.push(i)
    if (bytes[i] === 0x80 && bytes[i + 1] === 36) offs.push(i)
  }
  return { ons, offs }
}

const bassEvents = findBassNoteOnOff(midi)
assert(bassEvents.ons.length === 1, `tied bass should emit one note-on, got ${bassEvents.ons.length}`)
assert(bassEvents.offs.length === 1, "tied bass should emit one note-off")

console.log("step9 verification ok")
