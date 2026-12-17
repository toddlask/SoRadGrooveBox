import { useSyncExternalStore } from "react"

import { coveredTracks, PRESET_TRACKS } from "@/lib/music/studio"
import { parseStudio } from "@/lib/music/storage"
import type { StudioState } from "@/lib/music/types"

export const GLOBAL_PRESET_KEY = "sorad-groovebox.global-presets"

const MAX_PRESETS = 24
const MAX_NAME = 40

export type GlobalPreset = { name: string; state: StudioState }

function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null
  const name = value.trim().slice(0, MAX_NAME)
  return name.length > 0 ? name : null
}

function readState(value: unknown): StudioState | null {
  const state = parseStudio(value)
  if (!state || coveredTracks(state).length !== PRESET_TRACKS.length) return null
  return state
}

/** Read a library file. Every preset must restore the current track list. */
export function readGlobalLibrary(value: unknown): GlobalPreset[] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const record = value as { version?: unknown; presets?: unknown }
  if (record.version !== 1 || !Array.isArray(record.presets)) return null
  const presets: GlobalPreset[] = []
  for (const entry of record.presets) {
    if (!entry || typeof entry !== "object") return null
    const name = cleanName((entry as { name?: unknown }).name)
    const state = readState((entry as { state?: unknown }).state)
    if (!name || !state) return null
    const existing = presets.findIndex((preset) => preset.name === name)
    if (existing >= 0) presets[existing] = { name, state }
    else presets.push({ name, state })
  }
  return presets.slice(0, MAX_PRESETS)
}

export function globalLibraryFile(presets: readonly GlobalPreset[]): string {
  return JSON.stringify({ version: 1, tracks: [...PRESET_TRACKS], presets })
}

export function importGlobalLibrary(current: readonly GlobalPreset[], file: unknown): GlobalPreset[] | null {
  const incoming = readGlobalLibrary(file)
  if (!incoming) return null
  const merged = current.slice()
  for (const preset of incoming) {
    const index = merged.findIndex((item) => item.name === preset.name)
    if (index >= 0) merged[index] = preset
    else merged.push(preset)
  }
  return merged.slice(0, MAX_PRESETS)
}

export function upsertGlobalPreset(
  presets: readonly GlobalPreset[],
  name: string,
  state: StudioState,
): GlobalPreset[] | null {
  const clean = cleanName(name)
  const parsed = readState(JSON.parse(JSON.stringify(state)) as unknown)
  if (!clean || !parsed) return null
  const next = presets.filter((preset) => preset.name !== clean)
  next.push({ name: clean, state: parsed })
  return next.slice(-MAX_PRESETS)
}

export function renameGlobalPreset(
  presets: readonly GlobalPreset[],
  from: string,
  to: string,
): GlobalPreset[] | null {
  const nextName = cleanName(to)
  if (!nextName || !presets.some((preset) => preset.name === from)) return null
  if (nextName !== from && presets.some((preset) => preset.name === nextName)) return null
  return presets.map((preset) => (preset.name === from ? { ...preset, name: nextName } : preset))
}

export function deleteGlobalPreset(presets: readonly GlobalPreset[], name: string): GlobalPreset[] {
  return presets.filter((preset) => preset.name !== name)
}

let library: GlobalPreset[] = []
let loaded = false
const listeners = new Set<() => void>()

function snapshot(): GlobalPreset[] {
  if (!loaded && typeof window !== "undefined") {
    loaded = true
    library = loadGlobalLibrary()
  }
  return library
}

function emit(next: GlobalPreset[]) {
  library = next
  loaded = true
  for (const listener of listeners) listener()
}

export function useGlobalLibrary(): GlobalPreset[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    snapshot,
    () => library,
  )
}

export function commitGlobalLibrary(presets: readonly GlobalPreset[]): boolean {
  if (!storeGlobalLibrary(presets)) return false
  emit(presets.slice())
  return true
}

export function loadGlobalLibrary(): GlobalPreset[] {
  try {
    const raw = localStorage.getItem(GLOBAL_PRESET_KEY)
    if (!raw) return []
    return readGlobalLibrary(JSON.parse(raw) as unknown) ?? []
  } catch {
    return []
  }
}

export function storeGlobalLibrary(presets: readonly GlobalPreset[]): boolean {
  try {
    localStorage.setItem(GLOBAL_PRESET_KEY, globalLibraryFile(presets))
    return true
  } catch {
    return false
  }
}
