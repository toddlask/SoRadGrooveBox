import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { encodeMidi, MIDI_PPQ, readMidiNotes } from "./midi"
import { encodeMp3, mp3FrameCount } from "./mp3"
import { exportBars, exportNotes, stepTick } from "./notes"
import { decodeWav, encodeWav } from "./wav"
import { createTechno, createTrance, gateMidis, studioReducer } from "@/lib/music/studio"

function rms(samples: Float32Array): number {
  let sum = 0
  for (const sample of samples) sum += sample * sample
  return Math.sqrt(sum / Math.max(1, samples.length))
}

describe("wav", () => {
  it("round-trips a stereo tone", () => {
    const rate = 44100
    const left = new Float32Array(rate)
    const right = new Float32Array(rate)
    for (let index = 0; index < rate; index += 1) {
      left[index] = Math.sin((2 * Math.PI * 440 * index) / rate) * 0.5
      right[index] = left[index] * -0.25
    }
    const decoded = decodeWav(encodeWav([left, right], rate))
    assert.equal(decoded.sampleRate, rate)
    assert.equal(decoded.channels.length, 2)
    let peak = 0
    let peakIndex = 0
    for (let index = 0; index < left.length; index += 1) {
      if ((left[index] ?? 0) > peak) {
        peak = left[index] ?? 0
        peakIndex = index
      }
    }
    assert.ok((decoded.channels[0]?.[peakIndex] ?? 0) > 0.45)
    assert.ok((decoded.channels[1]?.[peakIndex] ?? 0) < -0.1)
    assert.ok(rms(decoded.channels[0] ?? new Float32Array()) > 0.3)
  })
})

describe("mp3", () => {
  it("writes MPEG frames and a different bitstream for silence and a tone", async () => {
    const rate = 44100
    const length = rate
    const tone = new Float32Array(length)
    for (let index = 0; index < length; index += 1) tone[index] = Math.sin((2 * Math.PI * 220 * index) / rate) * 0.8
    const loud = await encodeMp3(tone, tone, rate)
    const quiet = await encodeMp3(new Float32Array(length), new Float32Array(length), rate)
    assert.ok(mp3FrameCount(loud) > 20)
    assert.ok(mp3FrameCount(quiet) > 20)
    assert.notDeepEqual(loud, quiet)
  })
})

describe("midi", () => {
  it("opens the techno bass line as its own notes", () => {
    const groove = createTechno()
    const notes = exportNotes(groove).bassA
    const file = encodeMidi({ name: "Bass A", bpm: groove.bpm, notes })
    const opened = readMidiNotes(file)
    const gates = gateMidis(groove.bassA.patterns.A1).filter((midi): midi is number => midi !== null)
    assert.deepEqual(opened.map((note) => note.midi), gates)
    assert.equal(opened[0]?.tick, 0)
    assert.equal(opened[0]?.duration, MIDI_PPQ / 4)
    assert.equal(opened[0]?.channel, 0)
    assert.ok(opened.every((note) => note.channel === 0))
  })

  it("puts each drum hit on its own file and keeps the kits apart", () => {
    const groove = createTechno()
    const warm = readMidiNotes(encodeMidi({ name: "Warm kit", bpm: groove.bpm, notes: exportNotes(groove).warm }))
    const punch = readMidiNotes(encodeMidi({ name: "Punch kit", bpm: groove.bpm, notes: exportNotes(groove).punch }))
    assert.deepEqual(
      warm.filter((note) => note.midi === 36).map((note) => note.tick),
      [0, 4, 8, 12].map((step) => step * (MIDI_PPQ / 4)),
    )
    assert.equal(warm.some((note) => note.midi === 39), false)
    assert.deepEqual(
      punch.filter((note) => note.midi === 39).map((note) => note.tick),
      [4, 12].map((step) => step * (MIDI_PPQ / 4)),
    )
    assert.deepEqual(
      punch.filter((note) => note.midi === 46).map((note) => note.tick),
      [14 * (MIDI_PPQ / 4)],
    )
    assert.equal(punch.some((note) => note.midi === 42 && note.tick === 14 * (MIDI_PPQ / 4)), false)
    assert.ok(punch.every((note) => note.channel === 9))
    const muted = studioReducer(groove, { type: "machine-enabled", machine: "punch", enabled: false })
    assert.equal(exportNotes(muted).punch.length, 0)
    const empty = readMidiNotes(encodeMidi({ name: "Punch kit", bpm: muted.bpm, notes: [] }))
    assert.deepEqual(empty, [])
  })

  it("starts the song bass after the drum intro and delays shuffled offbeats", () => {
    const song = { ...createTechno(), mode: "song" as const }
    assert.deepEqual(exportBars(song), [0, 1, 2, 3, 4, 5, 6, 7])
    const bass = exportNotes(song).bassA
    assert.equal(bass[0]?.tick, 2 * 16 * (MIDI_PPQ / 4))
    const swung = studioReducer(createTechno(), { type: "shuffle", shuffle: 1 })
    assert.equal(stepTick(3, swung.shuffle, true), 3 * (MIDI_PPQ / 4) + MIDI_PPQ / 8)
    const cowbell = exportNotes(swung).warm.find((note) => note.midi === 56 && note.tick > 0)
    assert.equal(cowbell?.tick, stepTick(3, 1, true))
  })

  it("holds a slid trance note across several steps", () => {
    const first = exportNotes(createTrance()).bassB[0]
    assert.equal(first?.midi, 57)
    assert.ok((first?.duration ?? 0) > MIDI_PPQ / 4)
  })
})
