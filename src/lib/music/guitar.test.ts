import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { encodeMidi, readMidiNotes } from "@/lib/export/midi"
import { exportNotes } from "@/lib/export/notes"
import { createTechno, PATTERN_TRACKS, PRESET_TRACKS, randomPattern, studioReducer } from "./studio"

describe("guitar", () => {
  it("exports the guitar sequence on its own MIDI channel", () => {
    const groove = createTechno()
    const notes = exportNotes(groove).guitar
    assert.deepEqual(notes.map((note) => note.midi), [76, 79, 76, 84, 76])
    assert.equal(notes[0]?.channel, 7)
    const file = readMidiNotes(encodeMidi({ name: "Guitar", bpm: groove.bpm, notes }))
    assert.deepEqual(file.map((note) => note.midi), [76, 79, 76, 84, 76])
    assert.equal(exportNotes(groove).growl[0]?.channel, 6)
  })

  it("randomizes only the guitar", () => {
    const groove = createTechno()
    const next = randomPattern(groove, "guitar", () => 0)
    assert.notDeepEqual(next.guitar, groove.guitar)
    for (const track of PRESET_TRACKS) {
      if (track !== "guitar") assert.deepEqual(next[track], groove[track])
    }
    assert.ok(PATTERN_TRACKS.includes("guitar"))
    const edited = studioReducer(groove, { type: "guitar-step", step: 1, patch: { gate: false } })
    assert.equal(edited.guitar.steps[1]?.gate, false)
    assert.equal(edited.growl.steps[2]?.gate, groove.growl.steps[2]?.gate)
  })
})
