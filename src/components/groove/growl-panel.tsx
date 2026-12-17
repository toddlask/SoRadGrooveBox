"use client"

import { useState } from "react"

import { LabeledSlider, Panel } from "@/components/groove/controls"
import { STEP_GRID, STEP_WELL, StepNumbers, StepPad } from "@/components/groove/steps"
import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/ui/toggle"
import { noteName, NOTE_NAMES, rootMidi } from "@/lib/music/harmony"
import type { StudioAction } from "@/lib/music/studio"
import type { StudioState } from "@/lib/music/types"

export function GrowlPanel({
  state,
  currentStep,
  onChange,
}: {
  state: StudioState
  currentStep: number
  onChange: (action: StudioAction) => void
}) {
  const { growl } = state
  const [selected, setSelected] = useState(0)
  const step = growl.steps[selected]

  function patch(stepIndex: number, next: { midi?: number; gate?: boolean; accent?: boolean; slide?: boolean }) {
    onChange({ type: "growl-step", step: stepIndex, patch: next })
  }

  return (
    <Panel
      title="Growl"
      action={
        <Toggle
          size="sm"
          variant="outline"
          pressed={growl.enabled}
          onPressedChange={(enabled) => onChange({ type: "growl-enabled", enabled })}
          aria-label="Growl on"
        >
          {growl.enabled ? "On" : "Off"}
        </Toggle>
      }
    >
      <div className="grid gap-4">
        <p className="text-xs text-zinc-500">
          Synced saw into a sweeping resonant filter. Sync and Growl shape the snarl. Each step sets a note, an accent, and a slide.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <LabeledSlider label="Sync" min={0} max={100} step={1} value={growl.tone.sync} display={String(growl.tone.sync)} onChange={(sync) => onChange({ type: "growl-tone", patch: { sync } })} />
          <LabeledSlider label="Growl" min={0} max={100} step={1} value={growl.tone.growl} display={String(growl.tone.growl)} onChange={(growlAmount) => onChange({ type: "growl-tone", patch: { growl: growlAmount } })} />
          <LabeledSlider label="Cutoff" min={0} max={100} step={1} value={growl.tone.cutoff} display={String(growl.tone.cutoff)} onChange={(cutoff) => onChange({ type: "growl-tone", patch: { cutoff } })} />
          <LabeledSlider label="Resonance" min={0} max={100} step={1} value={growl.tone.resonance} display={String(growl.tone.resonance)} onChange={(resonance) => onChange({ type: "growl-tone", patch: { resonance } })} />
          <LabeledSlider label="Decay" min={0} max={100} step={1} value={growl.tone.decay} display={String(growl.tone.decay)} onChange={(decay) => onChange({ type: "growl-tone", patch: { decay } })} />
          <LabeledSlider label="Drive" min={0} max={100} step={1} value={growl.tone.drive} display={String(growl.tone.drive)} onChange={(drive) => onChange({ type: "growl-tone", patch: { drive } })} />
          <LabeledSlider label="Level" min={0} max={100} step={1} value={growl.tone.level} display={String(growl.tone.level)} onChange={(level) => onChange({ type: "growl-tone", patch: { level } })} />
        </div>
        <Button type="button" size="sm" variant="outline" aria-label="Random growl" onClick={() => onChange({ type: "random-pattern", track: "growl" })}>
          Random
        </Button>
        <div className={STEP_WELL}>
          <div className="grid gap-1">
            <StepNumbers currentStep={growl.enabled ? currentStep : -1} />
            <div className={STEP_GRID}>
              <span className="self-center font-mono text-[10px] text-zinc-400">NT</span>
              {growl.steps.map((cell, index) => (
                <StepPad
                  key={index}
                  pressed={cell.gate}
                  current={growl.enabled && index === currentStep}
                  selected={index === selected}
                  label={cell.gate ? `${noteName(cell.midi)}${cell.slide ? "~" : ""}` : "·"}
                  ariaLabel={`Growl step ${index + 1}`}
                  onClick={() => {
                    if (selected !== index) {
                      setSelected(index)
                      if (!cell.gate) patch(index, { gate: true })
                      return
                    }
                    patch(index, { gate: !cell.gate })
                  }}
                />
              ))}
            </div>
          </div>
        </div>
        {step ? (
          <div className="flex flex-wrap items-center gap-1">
            <Toggle size="sm" variant="outline" pressed={step.accent} onPressedChange={(on) => patch(selected, { accent: on, gate: true })} aria-label="Growl accent">
              Accent
            </Toggle>
            <Toggle size="sm" variant="outline" pressed={step.slide} onPressedChange={(on) => patch(selected, { slide: on, gate: true })} aria-label="Growl slide">
              Slide
            </Toggle>
            {NOTE_NAMES.map((label, pitch) => {
              const octave = Math.min(5, Math.max(1, Math.floor(step.midi / 12) - 1))
              return (
                <Button
                  key={label}
                  type="button"
                  size="sm"
                  variant={step.gate && step.midi % 12 === pitch ? "default" : "outline"}
                  onClick={() => patch(selected, { midi: rootMidi(pitch, octave), gate: true })}
                >
                  {label}
                </Button>
              )
            })}
          </div>
        ) : null}
      </div>
    </Panel>
  )
}
