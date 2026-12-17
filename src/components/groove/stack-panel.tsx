"use client"

import { useState } from "react"

import { ChoiceSelect, LabeledSlider, Panel } from "@/components/groove/controls"
import { STEP_GRID, STEP_WELL, StepNumbers, StepPad } from "@/components/groove/steps"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Toggle } from "@/components/ui/toggle"
import { noteName, NOTE_NAMES, rootMidi } from "@/lib/music/harmony"
import {
  addUserPreset,
  OSC_WAVES,
  readUserPresets,
  STACK_CATEGORIES,
  STACK_FILTERS,
  STACK_PRESETS,
  USER_STACK_KEY,
  type OscWave,
  type StackCategory,
  type StackFilter,
  type UserStackPreset,
} from "@/lib/music/stack"
import type { StudioAction } from "@/lib/music/studio"
import type { StudioState } from "@/lib/music/types"

export function StackPanel({
  state,
  currentStep,
  onChange,
}: {
  state: StudioState
  currentStep: number
  onChange: (action: StudioAction) => void
}) {
  const { stack } = state
  const [selected, setSelected] = useState(0)
  const [category, setCategory] = useState<StackCategory>("Basses")
  const [name, setName] = useState("")
  const [saved, setSaved] = useState<UserStackPreset[]>(() => readSaved())
  const step = stack.steps[selected]
  const inCategory = STACK_PRESETS.filter((preset) => preset.category === category)

  function patch(stepIndex: number, next: { midi?: number; gate?: boolean; accent?: boolean; slide?: boolean }) {
    onChange({ type: "stack-step", step: stepIndex, patch: next })
  }

  function savePreset() {
    if (!name.trim()) return
    const next = addUserPreset(saved, { name, tone: stack.tone })
    setSaved(next)
    try {
      localStorage.setItem(USER_STACK_KEY, JSON.stringify(next))
    } catch {
      // The preset still stays in this session.
    }
  }

  return (
    <Panel
      title="Stack"
      action={
        <Toggle
          size="sm"
          variant="outline"
          pressed={stack.enabled}
          onPressedChange={(enabled) => onChange({ type: "stack-enabled", enabled })}
          aria-label="Stack sequence on"
        >
          {stack.enabled ? "On" : "Off"}
        </Toggle>
      }
    >
      <div className="grid gap-4" data-stack-preset={stack.preset}>
        <p className="text-xs text-zinc-500">
          Eight-voice stack with two oscillators, sync, and a step sequence. Keys play it while the sequence is off.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-36 flex-1">
            <ChoiceSelect
              label="Category"
              value={category}
              options={STACK_CATEGORIES.map((item) => ({ value: item, label: item }))}
              onChange={(next: StackCategory) => setCategory(next)}
            />
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => onChange({ type: "stack-step-preset", direction: -1 })}>
            Previous
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onChange({ type: "stack-step-preset", direction: 1 })}>
            Next
          </Button>
        </div>
        <div className="flex flex-wrap gap-1">
          {inCategory.map((preset) => (
            <Button
              key={preset.id}
              type="button"
              size="sm"
              variant={stack.preset === preset.id ? "default" : "outline"}
              onClick={() => onChange({ type: "stack-preset", id: preset.id })}
            >
              {preset.name}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-40 flex-1">
            <Input aria-label="Preset name" placeholder="Save tone as" value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <Button type="button" size="sm" variant="outline" onClick={savePreset}>
            Save tone
          </Button>
          {saved.map((preset) => (
            <Button
              key={preset.name}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onChange({ type: "stack-tone", patch: preset.tone })}
            >
              {preset.name}
            </Button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceSelect
            label="Oscillator 1"
            value={stack.tone.wave1}
            options={OSC_WAVES.map((wave) => ({ value: wave, label: waveLabel(wave) }))}
            onChange={(wave1: OscWave) => onChange({ type: "stack-tone", patch: { wave1 } })}
          />
          <ChoiceSelect
            label="Oscillator 2"
            value={stack.tone.wave2}
            options={OSC_WAVES.map((wave) => ({ value: wave, label: waveLabel(wave) }))}
            onChange={(wave2: OscWave) => onChange({ type: "stack-tone", patch: { wave2 } })}
          />
          <ChoiceSelect
            label="Filter"
            value={stack.tone.filterMode}
            options={STACK_FILTERS.map((mode) => ({ value: mode, label: mode }))}
            onChange={(filterMode: StackFilter) => onChange({ type: "stack-tone", patch: { filterMode } })}
          />
          <LabeledSlider label="Voices" min={1} max={8} step={1} value={stack.tone.voices} display={String(stack.tone.voices)} onChange={(voices) => onChange({ type: "stack-tone", patch: { voices } })} />
          <LabeledSlider label="Detune" min={-24} max={24} step={1} value={stack.tone.detune} display={`${stack.tone.detune} st`} onChange={(detune) => onChange({ type: "stack-tone", patch: { detune } })} />
          <LabeledSlider label="Mix" min={0} max={100} step={1} value={stack.tone.mix} display={String(stack.tone.mix)} onChange={(mix) => onChange({ type: "stack-tone", patch: { mix } })} />
          <LabeledSlider label="Sync" min={0} max={100} step={1} value={stack.tone.sync} display={String(stack.tone.sync)} onChange={(sync) => onChange({ type: "stack-tone", patch: { sync } })} />
          <LabeledSlider label="Cross mod" min={0} max={100} step={1} value={stack.tone.xmod} display={String(stack.tone.xmod)} onChange={(xmod) => onChange({ type: "stack-tone", patch: { xmod } })} />
          <LabeledSlider label="Cutoff" min={0} max={100} step={1} value={stack.tone.cutoff} display={String(stack.tone.cutoff)} onChange={(cutoff) => onChange({ type: "stack-tone", patch: { cutoff } })} />
          <LabeledSlider label="Resonance" min={0} max={100} step={1} value={stack.tone.resonance} display={String(stack.tone.resonance)} onChange={(resonance) => onChange({ type: "stack-tone", patch: { resonance } })} />
          <LabeledSlider label="Filter env" min={0} max={100} step={1} value={stack.tone.filterEnv} display={String(stack.tone.filterEnv)} onChange={(filterEnv) => onChange({ type: "stack-tone", patch: { filterEnv } })} />
          <LabeledSlider label="Pitch env" min={-100} max={100} step={1} value={stack.tone.pitchEnv} display={String(stack.tone.pitchEnv)} onChange={(pitchEnv) => onChange({ type: "stack-tone", patch: { pitchEnv } })} />
          <LabeledSlider label="Attack" min={0} max={100} step={1} value={stack.tone.attack} display={String(stack.tone.attack)} onChange={(attack) => onChange({ type: "stack-tone", patch: { attack } })} />
          <LabeledSlider label="Decay" min={0} max={100} step={1} value={stack.tone.decay} display={String(stack.tone.decay)} onChange={(decay) => onChange({ type: "stack-tone", patch: { decay } })} />
          <LabeledSlider label="Sustain" min={0} max={100} step={1} value={stack.tone.sustain} display={String(stack.tone.sustain)} onChange={(sustain) => onChange({ type: "stack-tone", patch: { sustain } })} />
          <LabeledSlider label="Release" min={0} max={100} step={1} value={stack.tone.release} display={String(stack.tone.release)} onChange={(release) => onChange({ type: "stack-tone", patch: { release } })} />
          <LabeledSlider label="LFO rate" min={0} max={100} step={1} value={stack.tone.lfoRate} display={String(stack.tone.lfoRate)} onChange={(lfoRate) => onChange({ type: "stack-tone", patch: { lfoRate } })} />
          <LabeledSlider label="LFO depth" min={0} max={100} step={1} value={stack.tone.lfoDepth} display={String(stack.tone.lfoDepth)} onChange={(lfoDepth) => onChange({ type: "stack-tone", patch: { lfoDepth } })} />
          <LabeledSlider label="Drift" min={0} max={100} step={1} value={stack.tone.drift} display={String(stack.tone.drift)} onChange={(drift) => onChange({ type: "stack-tone", patch: { drift } })} />
          <LabeledSlider label="Level" min={0} max={100} step={1} value={stack.tone.level} display={String(stack.tone.level)} onChange={(level) => onChange({ type: "stack-tone", patch: { level } })} />
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Random stack"
            onClick={() => onChange({ type: "random-pattern", track: "stack" })}
          >
            Random
          </Button>
        </div>
        <div className={STEP_WELL}>
          <div className="grid gap-1">
            <StepNumbers currentStep={stack.enabled ? currentStep : -1} />
            <div className={STEP_GRID}>
              <span className="self-center font-mono text-[10px] text-zinc-400">NT</span>
              {stack.steps.map((cell, index) => (
                <StepPad
                  key={index}
                  pressed={cell.gate}
                  current={stack.enabled && index === currentStep}
                  selected={index === selected}
                  label={cell.gate ? `${noteName(cell.midi)}${cell.slide ? "~" : ""}` : "·"}
                  ariaLabel={`Stack step ${index + 1}`}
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
          <div className="grid gap-3">
            <div className="flex flex-wrap gap-1">
              <Toggle size="sm" variant="outline" pressed={step.accent} onPressedChange={(on) => patch(selected, { accent: on, gate: true })} aria-label="Stack accent">
                Accent
              </Toggle>
              <Toggle size="sm" variant="outline" pressed={step.slide} onPressedChange={(on) => patch(selected, { slide: on, gate: true })} aria-label="Stack slide">
                Slide
              </Toggle>
            </div>
            <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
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
          </div>
        ) : null}
      </div>
    </Panel>
  )
}

function waveLabel(wave: OscWave): string {
  if (wave === "saw") return "Saw"
  if (wave === "square") return "Square"
  if (wave === "triangle") return "Triangle"
  return "Noise"
}

function readSaved(): UserStackPreset[] {
  try {
    return readUserPresets(localStorage.getItem(USER_STACK_KEY))
  } catch {
    return []
  }
}
