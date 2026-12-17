import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { encodeMidi, readMidiNotes } from "@/lib/export/midi"
import { exportDroneControls, exportNotes } from "@/lib/export/notes"
import { advanceDrone, droneFromPreset, droneLevel } from "./drone"
import { addUserPreset, defaultStack, STACK_PRESETS, stepStackPreset, withStackTone } from "./stack"
import { createTechno, studioReducer } from "./studio"

describe("stack synth", () => {
  it("steps through original presets and keeps the voice count inside eight", () => {
    const categories = new Set(STACK_PRESETS.map((preset) => preset.category))
    assert.deepEqual([...categories], ["Basses", "Brass", "Keys", "Leads", "Pads", "Strings"])
    assert.ok(STACK_PRESETS.every((preset) => preset.tone.voices >= 1 && preset.tone.voices <= 8))
    const sync = STACK_PRESETS.find((preset) => preset.id === "sync-lead")
    assert.ok(sync && sync.tone.sync > 50 && sync.tone.xmod > 0)
    const next = stepStackPreset("sync-lead", 1)
    const previous = stepStackPreset(next.id, -1)
    assert.equal(previous.id, "sync-lead")
    const clamped = withStackTone(defaultStack().tone, { voices: 40, sync: 140, wave1: "saw" })
    assert.equal(clamped.voices, 8)
    assert.equal(clamped.sync, 100)
  })

  it("exports the step sequence as its own MIDI track when the stack is on", () => {
    let groove = studioReducer(createTechno(), { type: "stack-enabled", enabled: true })
    const notes = exportNotes(groove).stack
    assert.deepEqual(notes.map((note) => note.midi).slice(0, 4), [45, 48, 52, 48])
    assert.equal(notes[0]?.channel, 4)
    assert.ok(notes.some((note) => note.velocity > 100))
    const file = readMidiNotes(encodeMidi({ name: "Stack", bpm: groove.bpm, notes }))
    assert.equal(file[0]?.midi, 45)
    groove = studioReducer(groove, { type: "stack-enabled", enabled: false })
    assert.equal(exportNotes(groove).stack.length, 0)
    const saved = addUserPreset([], { name: "Night", tone: groove.stack.tone })
    assert.equal(saved[0]?.name, "Night")
    assert.equal(addUserPreset(saved, { name: "  ", tone: groove.stack.tone }).length, 1)
  })
})

describe("drone", () => {
  it("moves the shimmer above the sub for aurora and writes controllers instead of notes", () => {
    const aurora = droneFromPreset("aurora")
    const hum = droneFromPreset("hum")
    assert.ok((aurora.home[7] ?? 0) > (aurora.home[0] ?? 0))
    assert.ok((hum.home[0] ?? 0) > (hum.home[7] ?? 100))
    const drifted = advanceDrone(aurora)
    assert.notEqual(drifted.phase, aurora.phase)
    assert.equal(drifted.home[0], aurora.home[0])
    assert.notEqual(drifted.levels[3], aurora.levels[3])
    const still = droneLevel(40, 1, 0, false)
    assert.equal(still, 40)
    let groove = studioReducer(createTechno(), { type: "drone-preset", id: "choir" })
    assert.equal(exportNotes(groove).drone.length, 0)
    const controls = exportDroneControls(groove)
    assert.ok(controls.some((control) => control.controller === 20))
    assert.ok(controls.some((control) => control.controller === 27))
    assert.ok(controls.length > 8)
    groove = studioReducer(groove, { type: "drone-drift", drift: false })
    assert.equal(exportDroneControls(groove).length, 8)
  })
})
