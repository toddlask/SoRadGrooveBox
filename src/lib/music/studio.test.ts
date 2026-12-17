import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { migrateLegacy, parseStudio } from "./storage"
import {
  bassEvent,
  bassLine,
  createBody,
  createMarch,
  createTechno,
  createTrance,
  createWire,
  emptyHistory,
  gateMidis,
  hitGain,
  kitHits,
  coveredTracks,
  nextSongBar,
  PATTERN_TRACKS,
  playbackAt,
  PRESET_IDS,
  PRESETS,
  PRESET_TRACKS,
  randomPattern,
  recordEdit,
  redoEdit,
  studioReducer,
  undoEdit,
} from "./studio"
import { PUNCH_VOICES, STEP_COUNT, WARM_VOICES, type WarmVoice } from "./types"

function quiet<V extends string>(ids: readonly V[]): Record<V, boolean> {
  const mutes = {} as Record<V, boolean>
  for (const id of ids) mutes[id] = false
  return mutes
}

describe("starter grooves", () => {
  it("keeps the techno bass line and splits the old drums across both kits", () => {
    const groove = createTechno()
    assert.equal(groove.bpm, 132)
    assert.equal(groove.bassA.patterns.A1.steps.length, STEP_COUNT)
    assert.deepEqual(gateMidis(groove.bassA.patterns.A1).slice(0, 8), [45, null, 48, null, 52, null, 45, null])
    assert.equal(groove.warm.patterns.A1.lanes.kick[0], "hard")
    assert.equal(groove.warm.patterns.A1.lanes.kick[1], "off")
    assert.equal(groove.warm.patterns.A1.lanes.snare[4], "soft")
    assert.equal(groove.warm.patterns.A1.lanes.cowbell[3], "hard")
    assert.ok(groove.punch.patterns.A1.lanes.kick.every((hit) => hit === "off"))
    assert.equal(groove.punch.patterns.A1.lanes.clap[4], "hard")
    const hits = kitHits(groove.punch.patterns.A1, PUNCH_VOICES, quiet(PUNCH_VOICES), 14)
    assert.deepEqual(
      hits.map((hit) => hit.voice),
      ["openHat"],
    )
  })

  it("keeps the trance 16th-note line and a slower answer on the second bass", () => {
    const groove = createTrance()
    assert.equal(groove.bpm, 138)
    assert.deepEqual(gateMidis(groove.bassA.patterns.A1).slice(0, 4), [69, 72, 76, 81])
    assert.equal(groove.bassB.patterns.A1.steps[0]?.gate, true)
    assert.equal(groove.bassB.patterns.A1.steps[0]?.slide, true)
    assert.equal(groove.punch.patterns.A1.lanes.hat[1], "soft")
    assert.equal(groove.warm.patterns.A1.shuffle, true)
    assert.equal(groove.bassA.patterns.A1.shuffle, false)
  })
})

describe("song arrangement", () => {
  it("mutes the basses for the techno intro and opens the second line later", () => {
    const groove = { ...createTechno(), mode: "song" as const }
    const intro = playbackAt(groove, 0)
    assert.equal(intro.bassA.enabled, false)
    assert.equal(intro.bassB.enabled, false)
    assert.equal(intro.warm.enabled, true)
    assert.equal(intro.punch.patternId, "A1")
    const answer = playbackAt(groove, 4)
    assert.equal(answer.bassA.enabled, true)
    assert.equal(answer.bassB.enabled, true)
    assert.equal(answer.bassB.tone.cutoff, 30)
    const later = playbackAt(groove, 6)
    assert.equal(later.bassB.tone.cutoff, 66)
    const fill = playbackAt(groove, 7)
    assert.equal(fill.punch.patternId, "A2")
    assert.equal(playbackAt(createTechno(), 0).bassA.enabled, true)
  })

  it("loops inside the song range and writes the selected bar", () => {
    assert.equal(nextSongBar(0, 8, 7), 0)
    assert.equal(nextSongBar(2, 4, 5), 2)
    assert.equal(nextSongBar(2, 4, 0), 2)
    let groove = studioReducer(createTechno(), { type: "mode", mode: "song" })
    groove = studioReducer(groove, { type: "select-bar", bar: 3 })
    groove = studioReducer(groove, { type: "select-pattern", machine: "warm", pattern: "B2" })
    assert.equal(groove.song[3]?.warm.pattern, "B2")
    assert.equal(groove.warm.selected, "B2")
    assert.equal(groove.song[0]?.warm.pattern, "A1")
    groove = studioReducer(groove, { type: "machine-enabled", machine: "bassA", enabled: false })
    assert.equal(groove.song[3]?.bassA.enabled, false)
    assert.equal(groove.bassA.enabled, true)
  })
})

describe("pattern editing", () => {
  it("cycles a drum hit, slides a bass note, and clamps tempo", () => {
    let groove = studioReducer(createTechno(), { type: "cycle-warm", voice: "kick", step: 1 })
    assert.equal(groove.warm.patterns.A1.lanes.kick[1], "soft")
    groove = studioReducer(groove, { type: "cycle-warm", voice: "kick", step: 1 })
    assert.equal(groove.warm.patterns.A1.lanes.kick[1], "hard")
    groove = studioReducer(groove, { type: "bass-step", line: "bassA", step: 0, patch: { slide: true } })
    const next = bassEvent(groove.bassA.patterns.A1.steps[1]!, groove.bassA.patterns.A1.steps[0]!)
    assert.equal(next.kind, "note")
    if (next.kind === "note") assert.equal(next.glide, true)
    groove = studioReducer(groove, { type: "bpm", bpm: 20 })
    assert.equal(groove.bpm, 60)
    groove = studioReducer(groove, { type: "shuffle", shuffle: 2 })
    assert.equal(groove.shuffle, 1)
  })

  it("holds a slid note through a rest and stays quiet without the slide", () => {
    const previous = { midi: 40, gate: true, accent: true, slide: true }
    const rest = { midi: 43, gate: false, accent: true, slide: false }
    const tied = bassEvent(rest, previous)
    assert.deepEqual(tied, { kind: "note", midi: 43, accent: false, glide: true })
    assert.deepEqual(bassEvent(rest, { ...previous, slide: false }), { kind: "silent" })
  })

  it("makes hard hits louder than soft hits, and accents louder still", () => {
    assert.ok(hitGain("hard", false, "warm") > hitGain("soft", false, "warm"))
    assert.ok(hitGain("soft", true, "punch") > hitGain("soft", false, "punch"))
    const muted = quiet<WarmVoice>(WARM_VOICES)
    muted.kick = true
    const groove = createTechno()
    assert.deepEqual(kitHits(groove.warm.patterns.A1, WARM_VOICES, muted, 0), [])
  })
})

describe("saved grooves", () => {
  it("round-trips a groove and rejects a damaged one", () => {
    const groove = createTrance()
    const parsed = parseStudio(JSON.parse(JSON.stringify(groove)) as unknown)
    assert.deepEqual(parsed, groove)
    assert.equal(parseStudio({ ...groove, song: groove.song.slice(0, 4) }), null)
    assert.equal(parseStudio(null), null)
    assert.equal(parseStudio({ ...groove, version: 1 }), null)
  })

  it("maps a saved single-kit groove onto the warm kit and the first bass", () => {
    const legacy = {
      bpm: 132,
      swing: 0,
      drums: {
        kick: [true, ...Array.from({ length: 15 }, () => false)],
        snare: Array.from({ length: 16 }, () => false),
        hat: Array.from({ length: 16 }, (_, index) => index === 14),
        openHat: Array.from({ length: 16 }, (_, index) => index === 14),
        perc: Array.from({ length: 16 }, (_, index) => index === 3),
      },
      mutes: { kick: false, snare: false, hat: false, openHat: false, perc: false },
      synth: { waveform: "square", cutoff: 740, resonance: 0.7, attack: 0.01, decay: 0.14, sustain: 0.2, release: 0.08 },
      keyboardOctave: 4,
      root: 9,
      arpOctave: 2,
      scale: "minor",
      chordDegree: 0,
      chordSize: 3,
      spreadOctave: false,
      direction: "up",
      rate: 2,
      arpSteps: [0, null, 1, null, 2, null, 0, null, 1, null, 2, null, 0, null, 1, null],
      arpEnabled: true,
    }
    const migrated = migrateLegacy(legacy)
    assert.ok(migrated)
    if (!migrated) return
    assert.equal(migrated.warm.patterns.A1.lanes.kick[0], "hard")
    assert.equal(migrated.warm.patterns.A1.lanes.cowbell[3], "hard")
    assert.equal(migrated.punch.enabled, false)
    assert.equal(migrated.bassB.enabled, false)
    assert.equal(migrated.bassA.enabled, true)
    assert.equal(migrated.bassA.tone.wave, "square")
    assert.deepEqual(gateMidis(migrated.bassA.patterns.A1).slice(0, 8), [45, null, 48, null, 52, null, 45, null])
    const hats = kitHits(migrated.warm.patterns.A1, WARM_VOICES, quiet(WARM_VOICES), 14)
    assert.deepEqual(
      hats.map((hit) => hit.voice),
      ["openHat"],
    )
    assert.equal(migrateLegacy({ ...legacy, scale: "lydian" }), null)
    assert.equal(migrateLegacy({ ...legacy, arpSteps: legacy.arpSteps.slice(0, 4) }), null)
  })
})

describe("step sequences", () => {
  it("plays a slide into the next note and accents the gated step", () => {
    const pattern = bassLine([45, 48, null, 50], [0], [0])
    const accented = bassEvent(pattern.steps[0]!, null)
    const slid = bassEvent(pattern.steps[1]!, pattern.steps[0]!)
    assert.equal(accented.kind, "note")
    assert.equal(slid.kind, "note")
    if (accented.kind !== "note" || slid.kind !== "note") return
    assert.equal(accented.accent, true)
    assert.equal(accented.glide, false)
    assert.equal(slid.midi, 48)
    assert.equal(slid.glide, true)
    assert.equal(bassEvent(pattern.steps[2]!, pattern.steps[1]!).kind, "silent")
  })

  it("randomizes one track and leaves the others in place", () => {
    const groove = createTechno()
    const same = () => 0
    for (const track of PATTERN_TRACKS) {
      const next = randomPattern(groove, track, same)
      assert.notDeepEqual(next[track], groove[track])
      for (const other of PRESET_TRACKS) {
        if (other !== track) assert.deepEqual(next[other], groove[other])
      }
      const through = studioReducer(groove, { type: "random-pattern", track })
      assert.notDeepEqual(through[track], groove[track])
    }
  })
})

describe("edit history", () => {
  it("restores a pattern edit and a preset in both directions", () => {
    let history = emptyHistory()
    let state = createTechno()
    const edited = studioReducer(state, { type: "bass-step", line: "bassA", step: 1, patch: { gate: true, midi: 40 } })
    history = recordEdit(history, state)
    state = edited
    const undone = undoEdit(history, state)
    assert.ok(undone)
    if (!undone) return
    assert.equal(undone.state.bassA.patterns.A1.steps[1]?.gate, false)
    const redone = redoEdit(undone.history, undone.state)
    assert.ok(redone)
    if (!redone) return
    assert.equal(redone.state.bassA.patterns.A1.steps[1]?.midi, 40)

    history = recordEdit(emptyHistory(), createTechno())
    const loaded = studioReducer(createTechno(), { type: "replace", state: createWire() })
    const back = undoEdit(history, loaded)
    assert.ok(back)
    if (!back) return
    assert.equal(back.state.bpm, 132)
    assert.equal(back.state.stack.preset, "techno-stab")
    assert.deepEqual(back.state.drone, createTechno().drone)
    const forward = redoEdit(back.history, back.state)
    assert.ok(forward)
    if (!forward) return
    assert.equal(forward.state.bpm, 136)
    assert.deepEqual(forward.state.stack, createWire().stack)
    assert.deepEqual(forward.state.drone, createWire().drone)
    assert.deepEqual(coveredTracks(forward.state), [...PRESET_TRACKS])
  })
})

describe("groove presets", () => {
  it("restores every track, and each preset keeps its own stack and drone", () => {
    const stacks = new Set<string>()
    const drones = new Set<string>()
    const growls = new Set<string>()
    const guitars = new Set<string>()
    for (const id of PRESET_IDS) {
      const fresh = PRESETS[id].create()
      assert.deepEqual(coveredTracks(fresh), [...PRESET_TRACKS])
      const edited = studioReducer(studioReducer(fresh, { type: "stack-tone", patch: { cutoff: 3, sync: 1 } }), {
        type: "drone-band",
        index: 0,
        value: 1,
      })
      const loaded = studioReducer(edited, { type: "replace", state: PRESETS[id].create() })
      for (const track of PRESET_TRACKS) assert.deepEqual(loaded[track], fresh[track])
      stacks.add(`${fresh.stack.preset}:${fresh.stack.tone.sync}:${fresh.stack.steps.filter((step) => step.gate).length}`)
      drones.add(`${fresh.drone.preset}:${fresh.drone.enabled}:${fresh.drone.home.join(".")}`)
      growls.add(`${fresh.growl.enabled}:${fresh.growl.tone.sync}:${fresh.growl.steps.filter((step) => step.gate).length}`)
      guitars.add(`${fresh.guitar.enabled}:${fresh.guitar.tone.flange}:${fresh.guitar.steps.filter((step) => step.gate).length}`)
    }
    assert.equal(stacks.size, PRESET_IDS.length)
    assert.equal(drones.size, PRESET_IDS.length)
    assert.equal(growls.size, PRESET_IDS.length)
    assert.equal(guitars.size, PRESET_IDS.length)
  })
})

describe("electronic body presets", () => {
  it("loads a driven bass, a hard kick, and cold stabs at three tempos", () => {
    const body = createBody()
    const march = createMarch()
    const wire = createWire()
    assert.deepEqual([body.bpm, march.bpm, wire.bpm], [124, 112, 136])
    for (const groove of [body, march, wire]) {
      assert.equal(groove.distortion.bassA, true)
      assert.equal(groove.distortion.punch, true)
      assert.equal(groove.bassA.enabled, true)
      assert.equal(groove.punch.enabled, true)
      assert.equal(groove.warm.patterns.A1.lanes.kick[0], "hard")
      assert.equal(groove.warm.patterns.A1.lanes.kick[4], "hard")
      assert.ok(groove.bassA.patterns.A1.steps.some((step) => step.slide))
      assert.ok(groove.bassB.patterns.A1.steps.filter((step) => step.gate).length <= 6)
      assert.equal(groove.bassB.tone.decay <= 16, true)
      const parsed = parseStudio(JSON.parse(JSON.stringify(groove)) as unknown)
      assert.deepEqual(parsed, groove)
      const playing = playbackAt(groove, 0)
      assert.equal(playing.bassA.enabled, true)
      assert.equal(playing.warm.pattern.lanes.kick[0], "hard")
    }
    const bodyGates = body.bassA.patterns.A1.steps.filter((step) => step.gate).length
    const wireGates = wire.bassA.patterns.A1.steps.filter((step) => step.gate).length
    const marchGates = march.bassA.patterns.A1.steps.filter((step) => step.gate).length
    assert.equal(wireGates, 16)
    assert.ok(marchGates < bodyGates)
    assert.equal(march.bassA.patterns.A1.steps[0]?.midi, 40)
    assert.equal(body.bassA.tone.wave, "square")
    assert.equal(wire.bassA.tone.wave, "sawtooth")
    const intro = playbackAt({ ...body, mode: "song" }, 0)
    assert.equal(intro.bassA.enabled, false)
    assert.equal(intro.warm.enabled, true)
    assert.equal(playbackAt({ ...body, mode: "song" }, 4).bassB.enabled, true)
  })
})
