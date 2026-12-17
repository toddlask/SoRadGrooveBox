import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  deleteGlobalPreset,
  globalLibraryFile,
  importGlobalLibrary,
  readGlobalLibrary,
  renameGlobalPreset,
  upsertGlobalPreset,
} from "./global-presets"
import { coveredTracks, createTechno, createWire, PRESET_TRACKS } from "./studio"

describe("global presets", () => {
  it("saves every track and imports the exported file as the same groove", () => {
    const saved = upsertGlobalPreset([], "Night", createWire())
    assert.ok(saved)
    if (!saved) return
    const loaded = saved[0]?.state
    assert.ok(loaded)
    if (!loaded) return
    assert.deepEqual(coveredTracks(loaded), [...PRESET_TRACKS])
    for (const track of PRESET_TRACKS) assert.deepEqual(loaded[track], createWire()[track])
    assert.equal(loaded.bpm, createWire().bpm)
    assert.deepEqual(loaded.mixer, createWire().mixer)
    assert.deepEqual(loaded.song, createWire().song)

    const file = JSON.parse(globalLibraryFile(saved)) as { tracks: string[] }
    assert.deepEqual(file.tracks, [...PRESET_TRACKS])
    const imported = importGlobalLibrary([saved[0]!], file)
    assert.deepEqual(imported, saved)

    const renamed = renameGlobalPreset(saved, "Night", "Late")
    assert.equal(renamed?.[0]?.name, "Late")
    assert.deepEqual(renamed?.[0]?.state, loaded)
    assert.deepEqual(deleteGlobalPreset(renamed ?? [], "Late"), [])
    const both = upsertGlobalPreset(saved, "Day", createTechno())
    assert.deepEqual(both?.map((preset) => preset.name), ["Night", "Day"])
    const replaced = importGlobalLibrary(both ?? [], { version: 1, presets: [{ name: "Day", state: createWire() }] })
    assert.equal(replaced?.[1]?.state.bpm, createWire().bpm)
    assert.equal(replaced?.[0]?.state.bpm, createWire().bpm)
    assert.equal(upsertGlobalPreset([], "  ", createTechno()), null)
    assert.equal(readGlobalLibrary({ version: 2, presets: [] }), null)
    assert.equal(renameGlobalPreset(both ?? [], "Night", "Day"), null)
  })
})
