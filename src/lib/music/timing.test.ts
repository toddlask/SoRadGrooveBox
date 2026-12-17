import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  barDuration,
  cutoffToSlider,
  shuffleDelaySeconds,
  sliderToCutoff,
  stepDurationSeconds,
  stepInterval,
  stepStartTime,
} from "./timing"

function close(actual: number, expected: number, epsilon = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) < epsilon,
    `expected ${actual} to be within ${epsilon} of ${expected}`,
  )
}

describe("step timing", () => {
  it("uses straight 16th notes at 120 BPM", () => {
    close(stepDurationSeconds(120), 0.125)
    close(barDuration(120), 2)
    for (let step = 0; step < 16; step += 1) {
      close(stepInterval(120, 0, step), 0.125)
      close(stepStartTime(120, 0, step), step * 0.125)
    }
  })

  it("keeps a swung bar the same length as a straight bar", () => {
    for (const swing of [0, 0.5, 1]) {
      let total = 0
      for (let step = 0; step < 16; step += 1) total += stepInterval(140, swing, step)
      close(total, barDuration(140))
    }
  })

  it("delays offbeats without moving the following downbeat", () => {
    close(stepInterval(120, 1, 0), 0.1875)
    close(stepInterval(120, 1, 1), 0.0625)
    close(stepStartTime(120, 1, 2), 0.25)
    close(stepStartTime(120, 1, 4), 0.5)
    const starts = Array.from({ length: 16 }, (_, step) => stepStartTime(120, 1, step))
    for (let step = 1; step < starts.length; step += 1) {
      assert.ok((starts[step] ?? 0) > (starts[step - 1] ?? 0))
    }
  })

  it("delays only the offbeat when a pattern shuffles", () => {
    close(shuffleDelaySeconds(120, 1, 0), 0)
    close(shuffleDelaySeconds(120, 1, 1), 0.0625)
    close(shuffleDelaySeconds(120, 0, 1), 0)
    close(shuffleDelaySeconds(120, 0.5, 3), 0.03125)
  })

  it("clamps tempo into the playable range", () => {
    close(stepDurationSeconds(20), stepDurationSeconds(60))
    close(stepDurationSeconds(400), stepDurationSeconds(180))
  })

  it("maps cutoff logarithmically", () => {
    assert.equal(sliderToCutoff(0), 80)
    assert.equal(sliderToCutoff(100), 8000)
    const middle = sliderToCutoff(50)
    assert.ok(middle > 700 && middle < 900, `middle cutoff was ${middle}`)
    assert.ok(cutoffToSlider(800) >= 49 && cutoffToSlider(800) <= 51)
  })
})
