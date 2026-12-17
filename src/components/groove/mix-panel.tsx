"use client"

import { ChoiceSelect, LabeledSlider, Panel } from "@/components/groove/controls"
import { STEP_GRID, STEP_WELL, StepNumbers, StepPad } from "@/components/groove/steps"
import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/ui/toggle"
import { EXPORT_TRACKS, TRACK_NAMES } from "@/lib/export/notes"
import type { ExportKind } from "@/lib/export/download"
import type { StudioAction } from "@/lib/music/studio"
import {
  FILTER_MODES,
  FILTER_RHYTHMS,
  FILTER_RHYTHM_LABELS,
  FILTER_TARGETS,
  MACHINE_IDS,
  MACHINE_LABELS,
  type FilterMode,
  type FilterRhythm,
  type FilterTarget,
  type MachineId,
  type StudioState,
} from "@/lib/music/types"

const TARGET_LABELS: Record<FilterTarget, string> = {
  off: "Off",
  bassA: "Bass A",
  bassB: "Bass B",
  warm: "Warm kit",
  punch: "Punch kit",
}

export function MixPanel({
  state,
  currentStep,
  exporting,
  onChange,
  onExport,
}: {
  state: StudioState
  currentStep: number
  exporting: boolean
  onChange: (action: StudioAction) => void
  onExport: (kind: ExportKind) => void
}) {
  return (
    <div className="grid gap-4">
      <Panel title="Mixer">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {MACHINE_IDS.map((id) => (
            <Strip key={id} id={id} state={state} onChange={onChange} />
          ))}
        </div>
        <div className="mt-4 max-w-sm">
          <LabeledSlider
            label="Master"
            min={0}
            max={100}
            step={1}
            value={state.mixer.master}
            display={String(state.mixer.master)}
            onChange={(level) => onChange({ type: "master", level })}
          />
        </div>
      </Panel>
      <Panel title="Export">
        <p className="mb-3 text-xs text-zinc-500">
          {state.mode === "song"
            ? `The song loop, ${state.loopBars} bar${state.loopBars === 1 ? "" : "s"} from bar ${state.loopStart + 1}.`
            : "One bar of the patterns selected in pattern mode."}{" "}
          WAV and MP3 are the mix. Each MIDI file is one machine.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={exporting} onClick={() => onExport("wav")}>
            WAV
          </Button>
          <Button type="button" variant="outline" disabled={exporting} onClick={() => onExport("mp3")}>
            MP3
          </Button>
          {EXPORT_TRACKS.map((track) => (
            <Button key={track} type="button" variant="outline" disabled={exporting} onClick={() => onExport(track)}>
              {TRACK_NAMES[track]} MIDI
            </Button>
          ))}
        </div>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Delay">
          <div className="grid gap-3 sm:grid-cols-2">
            <LabeledSlider
              label="Time"
              min={1}
              max={16}
              step={1}
              value={state.delay.steps}
              display={`${state.delay.steps} steps`}
              onChange={(steps) => onChange({ type: "delay", patch: { steps } })}
            />
            <LabeledSlider
              label="Feedback"
              min={0}
              max={100}
              step={1}
              value={state.delay.feedback}
              display={String(state.delay.feedback)}
              onChange={(feedback) => onChange({ type: "delay", patch: { feedback } })}
            />
          </div>
          <p className="mt-3 text-xs text-zinc-500">One send, shared by every channel. Three steps is a dotted eighth.</p>
        </Panel>
        <Panel title="Drive">
          <div className="grid gap-3 sm:grid-cols-2">
            <LabeledSlider
              label="Amount"
              min={0}
              max={100}
              step={1}
              value={state.distortion.amount}
              display={String(state.distortion.amount)}
              onChange={(amount) => onChange({ type: "distortion", patch: { amount } })}
            />
            <LabeledSlider
              label="Shape"
              min={0}
              max={100}
              step={1}
              value={state.distortion.shape}
              display={String(state.distortion.shape)}
              onChange={(shape) => onChange({ type: "distortion", patch: { shape } })}
            />
          </div>
        </Panel>
        <Panel title="Pattern filter">
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <ChoiceSelect
                label="Route"
                value={state.filter.target}
                options={FILTER_TARGETS.map((id) => ({ value: id, label: TARGET_LABELS[id] }))}
                onChange={(target: FilterTarget) => onChange({ type: "filter", patch: { target } })}
              />
              <ChoiceSelect
                label="Mode"
                value={state.filter.mode}
                options={FILTER_MODES.map((mode) => ({ value: mode, label: mode === "lowpass" ? "Low pass" : "Band pass" }))}
                onChange={(mode: FilterMode) => onChange({ type: "filter", patch: { mode } })}
              />
              <LabeledSlider label="Frequency" min={0} max={100} step={1} value={state.filter.frequency} display={String(state.filter.frequency)} onChange={(frequency) => onChange({ type: "filter", patch: { frequency } })} />
              <LabeledSlider label="Resonance" min={0} max={100} step={1} value={state.filter.resonance} display={String(state.filter.resonance)} onChange={(resonance) => onChange({ type: "filter", patch: { resonance } })} />
              <LabeledSlider label="Amount" min={0} max={100} step={1} value={state.filter.amount} display={String(state.filter.amount)} onChange={(amount) => onChange({ type: "filter", patch: { amount } })} />
              <LabeledSlider label="Decay" min={0} max={100} step={1} value={state.filter.decay} display={String(state.filter.decay)} onChange={(decay) => onChange({ type: "filter", patch: { decay } })} />
            </div>
            <div className="flex flex-wrap gap-1">
              {FILTER_RHYTHMS.map((rhythm) => (
                <Button
                  key={rhythm}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onChange({ type: "filter-rhythm", rhythm: rhythm satisfies FilterRhythm })}
                >
                  {FILTER_RHYTHM_LABELS[rhythm]}
                </Button>
              ))}
            </div>
            <div className={STEP_WELL}>
              <div className="grid gap-1">
                <StepNumbers currentStep={currentStep} />
                <div className={STEP_GRID}>
                  <span className="self-center font-mono text-[10px] text-zinc-400">FL</span>
                  {state.filter.steps.map((hit, step) => (
                    <StepPad
                      key={step}
                      pressed={hit !== "off"}
                      soft={hit === "soft"}
                      current={step === currentStep}
                      ariaLabel={`Filter step ${step + 1}`}
                      onClick={() => onChange({ type: "filter-step", step })}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Panel>
        <Panel title="Compressor">
          <div className="grid gap-3 sm:grid-cols-2">
            <LabeledSlider
              label="Amount"
              min={0}
              max={100}
              step={1}
              value={state.compressor.amount}
              display={String(state.compressor.amount)}
              onChange={(amount) => onChange({ type: "compressor", patch: { amount } })}
            />
            <LabeledSlider
              label="Threshold"
              min={0}
              max={100}
              step={1}
              value={state.compressor.threshold}
              display={String(state.compressor.threshold)}
              onChange={(threshold) => onChange({ type: "compressor", patch: { threshold } })}
            />
          </div>
          <p className="mt-3 text-xs text-zinc-500">Sits on the master, after the channel levels and the delay return.</p>
        </Panel>
      </div>
    </div>
  )
}

function Strip({
  id,
  state,
  onChange,
}: {
  id: MachineId
  state: StudioState
  onChange: (action: StudioAction) => void
}) {
  const strip = state.mixer[id]
  return (
    <div className="grid gap-3 rounded-xl border border-white/10 bg-black/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-mono text-[11px] tracking-[0.16em] text-zinc-300 uppercase">{MACHINE_LABELS[id]}</h3>
        <Toggle
          size="sm"
          variant="outline"
          pressed={strip.on}
          onPressedChange={(on) => onChange({ type: "strip", channel: id, patch: { on } })}
          aria-label={`${MACHINE_LABELS[id]} channel`}
        >
          {strip.on ? "On" : "Off"}
        </Toggle>
      </div>
      <LabeledSlider label="Level" min={0} max={100} step={1} value={strip.level} display={String(strip.level)} onChange={(level) => onChange({ type: "strip", channel: id, patch: { level } })} />
      <LabeledSlider label="Pan" min={-100} max={100} step={1} value={strip.pan} display={strip.pan === 0 ? "C" : strip.pan < 0 ? `L${Math.abs(strip.pan)}` : `R${strip.pan}`} onChange={(pan) => onChange({ type: "strip", channel: id, patch: { pan } })} />
      <LabeledSlider label="Delay" min={0} max={100} step={1} value={strip.delay} display={String(strip.delay)} onChange={(delay) => onChange({ type: "strip", channel: id, patch: { delay } })} />
      <Toggle
        size="sm"
        variant="outline"
        pressed={state.distortion[id]}
        onPressedChange={(on) => onChange({ type: "distortion", patch: { [id]: on } })}
        aria-label={`${MACHINE_LABELS[id]} drive`}
      >
        Drive
      </Toggle>
    </div>
  )
}
