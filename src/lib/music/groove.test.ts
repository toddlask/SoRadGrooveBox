import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { chordMidis, resolveArpMidis, SCALE_INTERVALS } from "./harmony"
import { createTechno, createTrance, grooveReducer, hitsAt } from "./groove"
import { parseGroove } from "./storage"
import { STEP_COUNT } from "./types"

describe("drum pattern", () => {
  it("triggers the techno backbeat and chokes a closed hat under an open hat", () => {
    const groove = createTechno()
    assert.deepEqual(hitsAt(groove.drums, groove.mutes, 0), ["kick"])
    assert.deepEqual(hitsAt(groove.drums, groove.mutes, 2), ["hat"])
    assert.deepEqual(hitsAt(groove.drums, groove.mutes, 4), ["kick", "snare"])
    assert.equal(groove.drums.hat[14], true)
    assert.equal(groove.drums.openHat[14], true)
    assert.deepEqual(hitsAt(groove.drums, groove.mutes, 14), ["openHat"])
    const muted = grooveReducer(groove, { type: "mute", drum: "kick" })
    assert.deepEqual(hitsAt(muted.drums, muted.mutes, 0), [])
  })

  it("toggles a single step and leaves the rest of the bar alone", () => {
    const next = grooveReducer(createTechno(), { type: "toggle-step", drum: "kick", step: 1 })
    assert.equal(next.drums.kick[1], true)
    assert.equal(next.drums.kick.filter(Boolean).length, 5)
    assert.equal(next.drums.snare[4], true)
  })
})

describe("starter patterns", () => {
  it("builds a techno bass arp in sync with every other 16th", () => {
    const groove = createTechno()
    assert.equal(groove.bpm, 132)
    assert.equal(groove.arpSteps.length, STEP_COUNT)
    assert.deepEqual(groove.arpSteps.slice(0, 8), [0, null, 1, null, 2, null, 0, null])
    const line = resolveArpMidis(
      groove.arpSteps,
      chordMidis({
        rootPc: groove.root,
        octave: groove.arpOctave,
        scale: SCALE_INTERVALS[groove.scale],
        degree: groove.chordDegree,
        toneCount: groove.chordSize,
        spreadOctave: groove.spreadOctave,
      }),
    )
    assert.deepEqual(line.slice(0, 8), [45, null, 48, null, 52, null, 45, null])
  })

  it("builds a trance 16th-note arp with the octave root", () => {
    const groove = createTrance()
    assert.equal(groove.bpm, 138)
    assert.deepEqual(groove.arpSteps.slice(0, 8), [0, 1, 2, 3, 0, 1, 2, 3])
    const line = resolveArpMidis(
      groove.arpSteps,
      chordMidis({
        rootPc: groove.root,
        octave: groove.arpOctave,
        scale: SCALE_INTERVALS[groove.scale],
        degree: groove.chordDegree,
        toneCount: groove.chordSize,
        spreadOctave: groove.spreadOctave,
      }),
    )
    assert.deepEqual(line.slice(0, 4), [69, 72, 76, 81])
  })

  it("rewrites the arp when direction or rate changes and keeps manual edits until then", () => {
    const edited = grooveReducer(createTrance(), { type: "cycle-arp", step: 0 })
    assert.equal(edited.arpSteps[0], 1)
    const down = grooveReducer(edited, { type: "direction", direction: "down" })
    assert.deepEqual(down.arpSteps.slice(0, 4), [3, 2, 1, 0])
    const eighths = grooveReducer(down, { type: "rate", rate: 2 })
    assert.deepEqual(eighths.arpSteps.slice(0, 4), [3, null, 2, null])
  })

  it("clamps tempo and the chord degree when the scale shrinks", () => {
    let groove = grooveReducer(createTechno(), { type: "bpm", bpm: 20 })
    groove = grooveReducer(groove, { type: "bpm", bpm: 147.6 })
    assert.equal(groove.bpm, 148)
    groove = grooveReducer(groove, { type: "scale", scale: "major" })
    groove = grooveReducer(groove, { type: "degree", degree: 6 })
    groove = grooveReducer(groove, { type: "scale", scale: "minorPentatonic" })
    assert.equal(groove.chordDegree, 4)
    groove = grooveReducer(groove, { type: "swing", swing: 2 })
    assert.equal(groove.swing, 1)
  })
})

describe("saved patterns", () => {
  it("round-trips a pattern and rejects a damaged one", () => {
    const groove = createTrance()
    const parsed = parseGroove(JSON.parse(JSON.stringify(groove)) as unknown)
    assert.deepEqual(parsed, groove)
    assert.equal(parseGroove({ ...groove, arpSteps: groove.arpSteps.slice(0, 8) }), null)
    assert.equal(parseGroove(null), null)
    assert.equal(parseGroove({ ...groove, scale: "lydian" }), null)
  })
})
