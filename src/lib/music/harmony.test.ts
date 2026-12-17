import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  chordMidis,
  cycleArpStep,
  generateArpSteps,
  midiLabel,
  midiToFreq,
  orderArpeggio,
  resolveArpMidis,
  romanForDegree,
  rootMidi,
  SCALE_INTERVALS,
} from "./harmony"

describe("scales and chords", () => {
  it("names MIDI notes from scientific pitch", () => {
    assert.equal(rootMidi(0, 4), 60)
    assert.equal(midiLabel(60), "C4")
    assert.equal(midiLabel(69), "A4")
    assert.equal(midiLabel(45), "A2")
    assert.ok(Math.abs(midiToFreq(69) - 440) < 1e-9)
  })

  it("builds diatonic triads, including a major V in harmonic minor", () => {
    assert.deepEqual(
      chordMidis({
        rootPc: 0,
        octave: 4,
        scale: SCALE_INTERVALS.minor,
        degree: 0,
        toneCount: 3,
        spreadOctave: false,
      }),
      [60, 63, 67],
    )
    assert.equal(romanForDegree(SCALE_INTERVALS.minor, 0), "i")
    assert.equal(romanForDegree(SCALE_INTERVALS.minor, 1), "ii°")
    assert.equal(romanForDegree(SCALE_INTERVALS.minor, 4), "v")
    assert.equal(romanForDegree(SCALE_INTERVALS.major, 0), "I")
    assert.equal(romanForDegree(SCALE_INTERVALS.major, 1), "ii")
    assert.deepEqual(
      chordMidis({
        rootPc: 0,
        octave: 4,
        scale: SCALE_INTERVALS.harmonicMinor,
        degree: 4,
        toneCount: 3,
        spreadOctave: false,
      }),
      [67, 71, 74],
    )
    assert.equal(romanForDegree(SCALE_INTERVALS.harmonicMinor, 4), "V")
  })

  it("adds the root an octave up when the arp is spread", () => {
    assert.deepEqual(
      chordMidis({
        rootPc: 9,
        octave: 4,
        scale: SCALE_INTERVALS.minor,
        degree: 0,
        toneCount: 3,
        spreadOctave: true,
      }),
      [69, 72, 76, 81],
    )
  })
})

describe("arpeggios", () => {
  it("orders notes up, down, and up-down without repeating the ends", () => {
    assert.deepEqual(orderArpeggio([7, 0, 4], "up"), [0, 4, 7])
    assert.deepEqual(orderArpeggio([0, 4, 7], "down"), [7, 4, 0])
    assert.deepEqual(orderArpeggio([0, 4, 7], "upDown"), [0, 4, 7, 4])
    assert.deepEqual(orderArpeggio([0], "upDown"), [0])
  })

  it("places rests according to the clock division", () => {
    assert.deepEqual(generateArpSteps(3, "up", 1).slice(0, 6), [0, 1, 2, 0, 1, 2])
    assert.deepEqual(generateArpSteps(3, "down", 1).slice(0, 6), [2, 1, 0, 2, 1, 0])
    assert.deepEqual(generateArpSteps(3, "upDown", 1).slice(0, 8), [0, 1, 2, 1, 0, 1, 2, 1])
    assert.deepEqual(generateArpSteps(3, "up", 2).slice(0, 8), [0, null, 1, null, 2, null, 0, null])
    assert.deepEqual(generateArpSteps(3, "up", 4).slice(0, 8), [0, null, null, null, 1, null, null, null])
  })

  it("cycles a step through the chord tones and back to a rest", () => {
    assert.equal(cycleArpStep(null, 3), 0)
    assert.equal(cycleArpStep(0, 3), 1)
    assert.equal(cycleArpStep(1, 3), 2)
    assert.equal(cycleArpStep(2, 3), null)
    assert.equal(cycleArpStep(9, 3), 0)
  })

  it("resolves pattern indexes onto the current chord", () => {
    const tones = [69, 72, 76]
    assert.deepEqual(resolveArpMidis([0, null, 1, 2, 3], tones), [69, null, 72, 76, 69])
  })
})
