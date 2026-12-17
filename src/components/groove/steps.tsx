"use client"

import { cn } from "cn"

import { STEP_COUNT } from "@/lib/music/types"

export const STEP_GRID = "grid w-full min-w-[28rem] grid-cols-[2.35rem_repeat(16,minmax(0,1fr))] gap-px"
export const STEP_WELL = "step-well overflow-x-auto"

export function StepNumbers({ currentStep }: { currentStep: number }) {
  return (
    <div className={STEP_GRID}>
      <span className="sr-only">Step numbers</span>
      {Array.from({ length: STEP_COUNT }, (_, step) => (
        <span
          key={step}
          className="flex flex-col items-center gap-0.5"
        >
          <span className="step-led" data-lit={step === currentStep ? "true" : "false"} />
          <span
            className={cn(
              "text-center font-mono text-[9px] text-zinc-500",
              step % 4 === 0 && "text-zinc-300",
              step === currentStep && "text-white",
            )}
          >
            {step + 1}
          </span>
        </span>
      ))}
    </div>
  )
}

export function StepPad({
  pressed,
  soft = false,
  current = false,
  selected = false,
  label,
  ariaLabel,
  onClick,
}: {
  pressed: boolean
  soft?: boolean
  current?: boolean
  selected?: boolean
  label?: string
  ariaLabel: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cn(
        "h-8 min-w-0 rounded-[4px] border font-mono text-[8px] leading-none sm:h-9",
        pressed && !soft && "step-on border-white/50 text-zinc-900",
        pressed && soft && "border-white/30 bg-white/20 text-zinc-100",
        !pressed && "border-white/10 bg-zinc-950/80 text-zinc-500",
        selected && "ring-2 ring-zinc-400",
        current && "ring-2 ring-white",
      )}
    >
      {label}
    </button>
  )
}
