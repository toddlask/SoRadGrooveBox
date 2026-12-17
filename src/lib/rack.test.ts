import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { parseRack } from "./rack"

describe("rack finish", () => {
  it("defaults to the dark rack and accepts silver", () => {
    assert.equal(parseRack(null), "dark")
    assert.equal(parseRack("dark"), "dark")
    assert.equal(parseRack("silver"), "silver")
    assert.equal(parseRack("gold"), "dark")
  })
})
