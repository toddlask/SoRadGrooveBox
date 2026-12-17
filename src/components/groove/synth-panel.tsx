"use client"

import { LabeledSlider, Panel } from "@/components/groove/controls"
import { Piano } from "@/components/groove/piano"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cutoffToSlider, sliderToCutoff } from "@/lib/music/timing"
import { WAVEFORMS, type SynthParams, type Waveform } from "@/lib/music/types"

const WAVE_LABELS: Record<Waveform, string> = {
  sine: "Sine",
  square: "Square",
  sawtooth: "Saw",
  triangle: "Triangle",
}

export function SynthPanel({
  synth,
  octave,
  held,
  onWaveform,
  onCutoff,
  onResonance,
  onAttack,
  onDecay,
  onSustain,
  onRelease,
  onOctave,
  onNoteOn,
  onNoteOff,
}: {
  synth: SynthParams
  octave: number
  held: ReadonlySet<number>
  onWaveform: (waveform: Waveform) => void
  onCutoff: (cutoff: number) => void
  onResonance: (resonance: number) => void
  onAttack: (attack: number) => void
  onDecay: (decay: number) => void
  onSustain: (sustain: number) => void
  onRelease: (release: number) => void
  onOctave: (octave: number) => void
  onNoteOn: (midi: number) => void
  onNoteOff: (midi: number) => void
}) {
  return (
    <Panel title="Synth">
      <div className="grid gap-4">
        <div className="grid gap-1.5">
          <span className="text-xs font-medium text-zinc-300">Waveform</span>
          <ToggleGroup
            value={[synth.waveform]}
            onValueChange={(values) => {
              const next = values[0]
              if (next === "sine" || next === "square" || next === "sawtooth" || next === "triangle") {
                onWaveform(next)
              }
            }}
            className="grid w-full grid-cols-2 sm:grid-cols-4"
            spacing={1}
          >
            {WAVEFORMS.map((waveform) => (
              <ToggleGroupItem
                key={waveform}
                value={waveform}
                aria-label={`${WAVE_LABELS[waveform]} waveform`}
                className="w-full"
              >
                {WAVE_LABELS[waveform]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <LabeledSlider
            label="Cutoff"
            min={0}
            max={100}
            step={1}
            value={cutoffToSlider(synth.cutoff)}
            display={`${Math.round(synth.cutoff)} Hz`}
            onChange={(value) => onCutoff(sliderToCutoff(value))}
          />
          <LabeledSlider
            label="Resonance"
            min={0.2}
            max={14}
            step={0.1}
            value={synth.resonance}
            display={synth.resonance.toFixed(1)}
            onChange={onResonance}
          />
          <LabeledSlider
            label="Attack"
            min={0.005}
            max={1.2}
            step={0.005}
            value={synth.attack}
            display={`${Math.round(synth.attack * 1000)} ms`}
            onChange={onAttack}
          />
          <LabeledSlider
            label="Decay"
            min={0.02}
            max={1.5}
            step={0.01}
            value={synth.decay}
            display={`${Math.round(synth.decay * 1000)} ms`}
            onChange={onDecay}
          />
          <LabeledSlider
            label="Sustain"
            min={0}
            max={1}
            step={0.01}
            value={synth.sustain}
            display={`${Math.round(synth.sustain * 100)}%`}
            onChange={onSustain}
          />
          <LabeledSlider
            label="Release"
            min={0.02}
            max={2}
            step={0.01}
            value={synth.release}
            display={`${Math.round(synth.release * 1000)} ms`}
            onChange={onRelease}
          />
        </div>
        <Piano
          octave={octave}
          held={held}
          onOctave={onOctave}
          onNoteOn={onNoteOn}
          onNoteOff={onNoteOff}
        />
      </div>
    </Panel>
  )
}
