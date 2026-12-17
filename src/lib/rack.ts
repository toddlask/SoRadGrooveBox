import { useSyncExternalStore } from "react"

export const RACK_KEY = "sorad-groovebox.rack"
export type RackFinish = "dark" | "silver"

export function parseRack(value: unknown): RackFinish {
  return value === "silver" ? "silver" : "dark"
}

let finish: RackFinish = "dark"
let loaded = false
const listeners = new Set<() => void>()

function snapshot(): RackFinish {
  if (!loaded && typeof window !== "undefined") {
    loaded = true
    finish = parseRack(localStorage.getItem(RACK_KEY))
  }
  return finish
}

export function useRackFinish(): [RackFinish, (next: RackFinish) => void] {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    snapshot,
    () => "dark" as RackFinish,
  )
  return [
    current,
    (next) => {
      finish = parseRack(next)
      loaded = true
      try {
        localStorage.setItem(RACK_KEY, finish)
      } catch {
        // The choice still applies for this visit.
      }
      for (const listener of listeners) listener()
    },
  ]
}
