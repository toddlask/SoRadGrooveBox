"use client"

import { useState } from "react"

import { LabeledSlider, Panel } from "@/components/groove/controls"
import { STEP_GRID, STEP_WELL, StepNumbers, StepPad } from "@/components/groove/steps"
import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/ui/toggle"
import { noteName, NOTE_NAMES, rootMidi } from "@/lib/music/harmony"
import type { StudioAction } from "@/lib/music/studio"
import type { StudioState } from "@/lib/music/types"

export function GuitarPanel({
  state,
  currentStep,
  onChange,
}: {
  state: StudioState
  currentStep: number
  onChange: (action: StudioAction) => void
}) {
  const { guitar } = state
  const [selected, setSelected] = useState(0)
  const step = guitar.steps[selected]

  function patch(stepIndex: number, next: { midi?: number; gate?: boolean; accent?: boolean; slide?: boolean }) {
    onChange({ type: "guitar-step", step: stepIndex, patch: next })
  }

  return (
    <Panel
      title="Guitar"
      action={
        <Toggle
          size="sm"
          variant="outline"
          pressed={guitar.enabled}
          onPressedChange={(enabled) => onChange({ type: "guitar-enabled", enabled })}
          aria-label="Guitar on"
        >
          {guitar.enabled ? "On" : "Off"}
        </Toggle>
      }
    >
      <div className="grid gap-4">
        <p className="text-xs text-zinc-500">
          Bright driven tone with a flanger, a phaser, a delay, and a pitch dive. Each step sets a note, an accent, and a slide.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <LabeledSlider label="Drive" min={0} max={100} step={1} value={guitar.tone.drive} display={String(guitar.tone.drive)} onChange={(drive) => onChange({ type: "guitar-tone", patch: { drive } })} />
          <LabeledSlider label="Flange" min={0} max={100} step={1} value={guitar.tone.flange} display={String(guitar.tone.flange)} onChange={(flange) => onChange({ type: "guitar-tone", patch: { flange } })} />
          <LabeledSlider label="Phase" min={0} max={100} step={1} value={guitar.tone.phase} display={String(guitar.tone.phase)} onChange={(phase) => onChange({ type: "guitar-tone", patch: { phase } })} />
          <LabeledSlider label="Delay" min={0} max={100} step={1} value={guitar.tone.delay} display={String(guitar.tone.delay)} onChange={(delay) => onChange({ type: "guitar-tone", patch: { delay } })} />
          <LabeledSlider label="Dive" min={0} max={100} step={1} value={guitar.tone.dive} display={String(guitar.tone.dive)} onChange={(dive) => onChange({ type: "guitar-tone", patch: { dive } })} />
          <LabeledSlider label="Decay" min={0} max={100} step={1} value={guitar.tone.decay} display={String(guitar.tone.decay)} onChange={(decay) => onChange({ type: "guitar-tone", patch: { decay } })} />
          <LabeledSlider label="Level" min={0} max={100} step={1} value={guitar.tone.level} display={String(guitar.tone.level)} onChange={(level) => onChange({ type: "guitar-tone", patch: { level } })} />
        </div>
        <Button type="button" size="sm" variant="outline" aria-label="Random guitar" onClick={() => onChange({ type: "random-pattern", track: "guitar" })}>
          Random
        </Button>
        <div className={STEP_WELL}>
          <div className="grid gap-1">
            <StepNumbers currentStep={guitar.enabled ? currentStep : -1} />
            <div className={STEP_GRID}>
              <span className="self-center font-mono text-[10px] text-zinc-400">NT</span>
              {guitar.steps.map((cell, index) => (
                <StepPad
                  key={index}
                  pressed={cell.gate}
                  current={guitar.enabled && index === currentStep}
                  selected={index === selected}
                  label={cell.gate ? `${noteName(cell.midi)}${cell.slide ? "~" : ""}` : "·"}
                  ariaLabel={`Guitar step ${index + 1}`}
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
            <Toggle size="sm" variant="outline" pressed={step.accent} onPressedChange={(on) => patch(selected, { accent: on, gate: true })} aria-label="Guitar accent">
              Accent
            </Toggle>
            <Toggle size="sm" variant="outline" pressed={step.slide} onPressedChange={(on) => patch(selected, { slide: on, gate: true })} aria-label="Guitar slide">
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
