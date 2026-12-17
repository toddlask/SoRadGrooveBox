"use client"

import { cn } from "cn"

import { Toggle } from "@/components/ui/toggle"
import { Panel } from "@/components/groove/controls"
import {
  DRUM_IDS,
  DRUM_LABELS,
  DRUM_SHORT,
  STEP_COUNT,
  type DrumId,
  type DrumPattern,
  type Mutes,
} from "@/lib/music/types"

export function DrumRack({
  drums,
  mutes,
  currentStep,
  onToggle,
  onMute,
}: {
  drums: DrumPattern
  mutes: Mutes
  currentStep: number
  onToggle: (drum: DrumId, step: number) => void
  onMute: (drum: DrumId) => void
}) {
  return (
    <Panel title="Drums">
      <div className="grid gap-1">
        <div className="grid grid-cols-[2.25rem_repeat(16,minmax(0,1fr))] gap-px">
          <span className="sr-only">Step numbers</span>
          {Array.from({ length: STEP_COUNT }, (_, step) => (
            <span
              key={step}
              className={cn(
                "text-center font-mono text-[9px] text-zinc-500",
                step % 4 === 0 && "text-zinc-300",
                step === currentStep && "text-white",
              )}
            >
              {step + 1}
            </span>
          ))}
        </div>
        {DRUM_IDS.map((drum) => (
          <div
            key={drum}
            className={cn(
              "grid grid-cols-[2.25rem_repeat(16,minmax(0,1fr))] gap-px",
              mutes[drum] && "opacity-45",
            )}
          >
            <Toggle
              size="sm"
              pressed={mutes[drum]}
              onPressedChange={() => onMute(drum)}
              aria-label={`Mute ${DRUM_LABELS[drum]}`}
              className="h-11 w-full px-0 font-mono text-[10px]"
            >
              {DRUM_SHORT[drum]}
            </Toggle>
            {drums[drum].map((active, step) => (
              <button
                key={step}
                type="button"
                aria-pressed={active}
                aria-label={`${DRUM_LABELS[drum]} step ${step + 1}`}
                onClick={() => onToggle(drum, step)}
                className={cn(
                  "h-11 min-w-0 rounded-[4px] border",
                  active ? "step-on border-white/50" : "border-white/10 bg-zinc-950/80",
                  step === currentStep && "ring-1 ring-white",
                  step % 4 === 0 && "border-l-white/25",
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </Panel>
  )
}
