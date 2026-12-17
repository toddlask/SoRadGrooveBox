export const DRONE_BANDS = ["Sub", "Low", "Body", "Mid", "Presence", "High", "Air", "Shimmer"] as const

export type DronePresetId = "hum" | "choir" | "space" | "aurora"

export type DroneState = {
  enabled: boolean
  levels: number[]
  home: number[]
  width: number
  drift: boolean
  phase: number
  preset: DronePresetId
}

export const DRONE_PRESETS: Record<DronePresetId, { name: string; home: number[] }> = {
  hum: { name: "Hum", home: [82, 74, 46, 18, 6, 2, 0, 0] },
  choir: { name: "Choir", home: [16, 28, 62, 80, 68, 36, 14, 6] },
  space: { name: "Space", home: [64, 22, 6, 10, 16, 38, 58, 36] },
  aurora: { name: "Aurora", home: [12, 18, 24, 42, 58, 76, 86, 70] },
}

function levels(home: readonly number[]): number[] {
  return home.map((value) => clamp(value, 0, 100))
}

export function defaultDrone(): DroneState {
  const home = levels(DRONE_PRESETS.hum.home.map((value) => Math.round(value * 0.35)))
  return { enabled: false, levels: [...home], home, width: 40, drift: false, phase: 0, preset: "hum" }
}

export function droneFromPreset(id: DronePresetId): DroneState {
  const home = levels(DRONE_PRESETS[id].home)
  return { enabled: true, levels: [...home], home, width: id === "space" || id === "aurora" ? 78 : 46, drift: true, phase: 0, preset: id }
}

export function droneLevel(home: number, index: number, phase: number, drift: boolean): number {
  if (!drift) return clamp(home, 0, 100)
  const wobble = Math.sin(phase + index * 0.65) * 16
  return clamp(home + wobble, 0, 100)
}

export function advanceDrone(drone: DroneState): DroneState {
  if (!drone.drift) return { ...drone, levels: [...drone.home] }
  const phase = drone.phase + 0.35
  return {
    ...drone,
    phase,
    levels: drone.home.map((home, index) => droneLevel(home, index, phase, true)),
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}
