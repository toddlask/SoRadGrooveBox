"use client"

import { useState } from "react"

import { ChoiceSelect, LabeledSlider, Panel } from "@/components/groove/controls"
import { Piano } from "@/components/groove/piano"
import { STEP_GRID, StepNumbers, StepPad } from "@/components/groove/steps"
import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { noteName, NOTE_NAMES, rootMidi, SCALE_LABELS } from "@/lib/music/harmony"
import { effectiveBassTone, machineEnabled, type StudioAction } from "@/lib/music/studio"
import {
  ARP_DIRECTIONS,
  ARP_RATES,
  BASS_WAVES,
  SCALE_IDS,
  type ArpDirection,
  type ArpRate,
  type BassId,
  type BassWave,
  type ScaleId,
  type StudioState,
} from "@/lib/music/types"

const WAVE_LABELS: Record<BassWave, string> = { sawtooth: "Saw", square: "Square" }
const DIRECTION_LABELS: Record<ArpDirection, string> = { up: "Up", down: "Down", upDown: "Up & down" }
const RATE_LABELS: Record<ArpRate, string> = { 1: "16ths", 2: "8ths", 4: "Quarters" }

export function BassPanel({
  line,
  state,
  currentStep,
  held,
  canPaste,
  canUndo,
  onChange,
  onNoteOn,
  onNoteOff,
  onCopy,
  onPaste,
  onUndo,
}: {
  line: BassId
  state: StudioState
  currentStep: number
  held: ReadonlySet<number>
  canPaste: boolean
  canUndo: boolean
  onChange: (action: StudioAction) => void
  onNoteOn: (midi: number) => void
  onNoteOff: (midi: number) => void
  onCopy: () => void
  onPaste: () => void
  onUndo: () => void
}) {
  const [selected, setSelected] = useState(0)
  const machine = state[line]
  const pattern = machine.patterns[machine.selected]
  const tone = effectiveBassTone(state, line)
  const enabled = machineEnabled(state, line)
  const step = pattern.steps[selected]
  const override = state.mode === "song" && state.song[state.songIndex]?.[line].tone !== null
  const stepOctave = step ? Math.min(5, Math.max(1, Math.floor(step.midi / 12) - 1)) : 2

  function patch(stepIndex: number, next: { midi?: number; gate?: boolean; accent?: boolean; slide?: boolean }) {
    onChange({ type: "bass-step", line, step: stepIndex, patch: next })
  }

  return (
    <Panel
      title={line === "bassA" ? "Bass A" : "Bass B"}
      action={
        <Toggle
          size="sm"
          variant="outline"
          pressed={enabled}
          onPressedChange={(on) => onChange({ type: "machine-enabled", machine: line, enabled: on })}
          aria-label={`${line === "bassA" ? "Bass A" : "Bass B"} on`}
        >
          {enabled ? "On" : "Off"}
        </Toggle>
      }
    >
      <div className="grid gap-4">
        <p className="text-xs text-zinc-500">
          {line === "bassA" ? "Low resonant line." : "Second resonant line."} Pattern {machine.selected}
          {pattern.shuffle ? " · shuffle" : " · straight"}
          {override ? " · bar sound" : ""}
        </p>
        <div className="flex flex-wrap gap-1">
          <Button type="button" size="sm" variant="outline" onClick={onCopy}>
            Copy
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={!canPaste} onClick={onPaste}>
            Paste
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onChange({ type: "duplicate-pattern", machine: line })}
          >
            Duplicate
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onChange({ type: "clear-pattern", machine: line })}
          >
            Clear
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={!canUndo} onClick={onUndo}>
            Undo
          </Button>
          <Toggle
            size="sm"
            variant="outline"
            pressed={pattern.shuffle}
            onPressedChange={(on) => onChange({ type: "bass-shuffle", line, shuffle: on })}
            aria-label="Shuffle this bass pattern"
          >
            Shuffle
          </Toggle>
        </div>
        <div className="overflow-x-auto">
          <div className="grid gap-1">
            <StepNumbers currentStep={currentStep} />
            <div className={STEP_GRID}>
              <span className="self-center font-mono text-[10px] text-zinc-400">NT</span>
              {pattern.steps.map((cell, index) => (
                <StepPad
                  key={index}
                  pressed={cell.gate}
                  current={index === currentStep}
                  selected={index === selected}
                  label={cell.gate ? `${noteName(cell.midi)}${cell.slide ? "~" : ""}` : "·"}
                  ariaLabel={`${line === "bassA" ? "Bass A" : "Bass B"} step ${index + 1}`}
                  onClick={() => {
                    if (selected !== index) {
                      setSelected(index)
                      if (!cell.gate) patch(index, { gate: true, midi: cell.midi })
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] tracking-[0.18em] text-zinc-400 uppercase">
                Step {selected + 1}
              </span>
              <div className="flex gap-1">
                <Toggle size="sm" variant="outline" pressed={step.accent} onPressedChange={(on) => patch(selected, { accent: on, gate: true })} aria-label="Accent step">
                  Accent
                </Toggle>
                <Toggle size="sm" variant="outline" pressed={step.slide} onPressedChange={(on) => patch(selected, { slide: on, gate: true })} aria-label="Slide step">
                  Slide
                </Toggle>
              </div>
            </div>
            <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
              {NOTE_NAMES.map((name, pitch) => (
                <Button
                  key={name}
                  type="button"
                  size="sm"
                  variant={step.gate && step.midi % 12 === pitch ? "default" : "outline"}
                  aria-pressed={step.gate && step.midi % 12 === pitch}
                  onClick={() => patch(selected, { midi: rootMidi(pitch, stepOctave), gate: true })}
                >
                  {name}
                </Button>
              ))}
            </div>
            <LabeledSlider
              label="Octave"
              min={1}
              max={5}
              step={1}
              value={stepOctave}
              display={String(stepOctave)}
              onChange={(octave) => patch(selected, { midi: rootMidi(step.midi % 12, octave), gate: true })}
            />
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <span className="text-xs font-medium text-zinc-300">Wave</span>
            <ToggleGroup
              value={[tone.wave]}
              onValueChange={(values) => {
                const next = values[0]
                if (next === "sawtooth" || next === "square") {
                  onChange({ type: "bass-tone", line, patch: { wave: next } })
                }
              }}
              className="grid w-full grid-cols-2"
              spacing={1}
            >
              {BASS_WAVES.map((wave) => (
                <ToggleGroupItem key={wave} value={wave} aria-label={`${WAVE_LABELS[wave]} wave`} className="w-full">
                  {WAVE_LABELS[wave]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <LabeledSlider label="Tune" min={-12} max={12} step={1} value={tone.tune} display={`${tone.tune} st`} onChange={(tune) => onChange({ type: "bass-tone", line, patch: { tune } })} />
          <LabeledSlider label="Cutoff" min={0} max={100} step={1} value={tone.cutoff} display={String(tone.cutoff)} onChange={(cutoff) => onChange({ type: "bass-tone", line, patch: { cutoff } })} />
          <LabeledSlider label="Resonance" min={0} max={100} step={1} value={tone.resonance} display={String(tone.resonance)} onChange={(resonance) => onChange({ type: "bass-tone", line, patch: { resonance } })} />
          <LabeledSlider label="Env mod" min={0} max={100} step={1} value={tone.envMod} display={String(tone.envMod)} onChange={(envMod) => onChange({ type: "bass-tone", line, patch: { envMod } })} />
          <LabeledSlider label="Decay" min={0} max={100} step={1} value={tone.decay} display={String(tone.decay)} onChange={(decay) => onChange({ type: "bass-tone", line, patch: { decay } })} />
          <LabeledSlider label="Accent" min={0} max={100} step={1} value={tone.accent} display={String(tone.accent)} onChange={(accent) => onChange({ type: "bass-tone", line, patch: { accent } })} />
        </div>
        {state.mode === "song" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!override}
            onClick={() => onChange({ type: "clear-bass-tone", line })}
          >
            Use the main bass sound on this bar
          </Button>
        ) : null}
        <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-2">
          <div className="sm:col-span-2 flex items-center justify-between gap-2">
            <h3 className="font-mono text-[11px] tracking-[0.18em] text-zinc-400 uppercase">Line writer</h3>
            <Button type="button" size="sm" onClick={() => onChange({ type: "write-line", line })}>
              Write line
            </Button>
          </div>
          <ChoiceSelect
            label="Root"
            value={String(state.root)}
            options={NOTE_NAMES.map((name, index) => ({ value: String(index), label: name }))}
            onChange={(value) => onChange({ type: "root", root: Number(value) })}
          />
          <ChoiceSelect
            label="Scale"
            value={state.scale}
            options={SCALE_IDS.map((id) => ({ value: id, label: SCALE_LABELS[id] }))}
            onChange={(scale: ScaleId) => onChange({ type: "scale", scale })}
          />
          <ChoiceSelect
            label="Direction"
            value={state.direction}
            options={ARP_DIRECTIONS.map((id) => ({ value: id, label: DIRECTION_LABELS[id] }))}
            onChange={(direction: ArpDirection) => onChange({ type: "direction", direction })}
          />
          <ChoiceSelect
            label="Rate"
            value={String(state.rate)}
            options={ARP_RATES.map((rate) => ({ value: String(rate), label: RATE_LABELS[rate] }))}
            onChange={(value) => {
              const rate = Number(value)
              if (rate === 1 || rate === 2 || rate === 4) onChange({ type: "rate", rate })
            }}
          />
          <LabeledSlider
            label="Line octave"
            min={1}
            max={6}
            step={1}
            value={state.lineOctave}
            display={String(state.lineOctave)}
            onChange={(octave) => onChange({ type: "line-octave", octave })}
          />
          <div className="flex items-end gap-1">
            <Toggle
              variant="outline"
              pressed={state.chordSize === 4}
              onPressedChange={(on) => onChange({ type: "chord-size", size: on ? 4 : 3 })}
              aria-label="Four note chord"
            >
              {state.chordSize === 4 ? "7th" : "Triad"}
            </Toggle>
            <Toggle
              variant="outline"
              pressed={state.spreadOctave}
              onPressedChange={(on) => onChange({ type: "spread", spread: on })}
              aria-label="Repeat the root an octave up"
            >
              Octave
            </Toggle>
          </div>
        </div>
        <Piano
          octave={state.keyboardOctave}
          held={held}
          onOctave={(octave) => onChange({ type: "keyboard-octave", octave })}
          onNoteOn={onNoteOn}
          onNoteOff={onNoteOff}
        />
      </div>
    </Panel>
  )
}
