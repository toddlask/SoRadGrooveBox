"use client"

import { LabeledSlider, Panel } from "@/components/groove/controls"
import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/ui/toggle"
import { DRONE_BANDS, DRONE_PRESETS, type DronePresetId } from "@/lib/music/drone"
import type { StudioAction } from "@/lib/music/studio"
import type { StudioState } from "@/lib/music/types"

const PRESET_IDS: DronePresetId[] = ["hum", "choir", "space", "aurora"]

export function DronePanel({ state, onChange }: { state: StudioState; onChange: (action: StudioAction) => void }) {
  const { drone } = state
  return (
    <Panel
      title="Drone"
      action={
        <Toggle
          size="sm"
          variant="outline"
          pressed={drone.enabled}
          onPressedChange={(enabled) => onChange({ type: "drone-enabled", enabled })}
          aria-label="Drone on"
        >
          {drone.enabled ? "On" : "Off"}
        </Toggle>
      }
    >
      <div className="grid gap-4" data-drone-preset={drone.preset} data-drone-phase={drone.phase}>
        <p className="text-xs text-zinc-500">
          Layered bands from sub-bass to shimmer. Drift slowly moves each band around the preset. It has no notes, so its MIDI file is controller data.
        </p>
        <div className="flex flex-wrap gap-1">
          {PRESET_IDS.map((id) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant={drone.preset === id && drone.enabled ? "default" : "outline"}
              onClick={() => onChange({ type: "drone-preset", id })}
            >
              {DRONE_PRESETS[id].name}
            </Button>
          ))}
          <Toggle size="sm" variant="outline" pressed={drone.drift} onPressedChange={(drift) => onChange({ type: "drone-drift", drift })} aria-label="Drift bands">
            Drift
          </Toggle>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Random drone"
            onClick={() => onChange({ type: "random-pattern", track: "drone" })}
          >
            Random
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {DRONE_BANDS.map((label, index) => (
            <LabeledSlider
              key={label}
              label={label}
              min={0}
              max={100}
              step={1}
              value={Math.round(drone.levels[index] ?? 0)}
              display={String(Math.round(drone.levels[index] ?? 0))}
              onChange={(value) => onChange({ type: "drone-band", index, value })}
            />
          ))}
        </div>
        <LabeledSlider
          label="Width"
          min={0}
          max={100}
          step={1}
          value={drone.width}
          display={String(drone.width)}
          onChange={(width) => onChange({ type: "drone-width", width })}
        />
      </div>
    </Panel>
  )
}
