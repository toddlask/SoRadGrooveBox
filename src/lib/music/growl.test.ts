import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { encodeMidi, readMidiNotes } from "@/lib/export/midi"
import { exportNotes } from "@/lib/export/notes"
import { createTechno, PATTERN_TRACKS, PRESET_TRACKS, randomPattern, studioReducer } from "./studio"

describe("growl", () => {
  it("exports the growl sequence on its own MIDI channel", () => {
    const groove = createTechno()
    const notes = exportNotes(groove).growl
    assert.deepEqual(notes.map((note) => note.midi), [64, 67, 64, 72])
    assert.equal(notes[0]?.channel, 6)
    const file = readMidiNotes(encodeMidi({ name: "Growl", bpm: groove.bpm, notes }))
    assert.deepEqual(file.map((note) => note.midi), [64, 67, 64, 72])
  })

  it("randomizes only the growl", () => {
    const groove = createTechno()
    const next = randomPattern(groove, "growl", () => 0)
    assert.notDeepEqual(next.growl, groove.growl)
    for (const track of PRESET_TRACKS) {
      if (track !== "growl") assert.deepEqual(next[track], groove[track])
    }
    assert.ok(PATTERN_TRACKS.includes("growl"))
    const edited = studioReducer(groove, { type: "growl-step", step: 2, patch: { gate: false } })
    assert.equal(edited.growl.steps[2]?.gate, false)
    assert.equal(edited.bassA.patterns.A1.steps[2]?.gate, groove.bassA.patterns.A1.steps[2]?.gate)
  })
})
