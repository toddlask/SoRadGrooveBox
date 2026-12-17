"use client"

import { cn } from "cn"

import { ChoiceSelect, Panel } from "@/components/groove/controls"
import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  chordMidis,
  midiLabel,
  noteName,
  NOTE_NAMES,
  romanForDegree,
  SCALE_INTERVALS,
  SCALE_LABELS,
} from "@/lib/music/harmony"
import {
  ARP_DIRECTIONS,
  ARP_RATES,
  SCALE_IDS,
  type ArpDirection,
  type ArpRate,
  type GrooveState,
  type ScaleId,
} from "@/lib/music/types"

const DIRECTION_LABELS: Record<ArpDirection, string> = {
  up: "Up",
  down: "Down",
  upDown: "Up-down",
}

const RATE_LABELS: Record<ArpRate, string> = {
  1: "1/16",
  2: "1/8",
  4: "1/4",
}

export function ArpPanel({
  state,
  currentStep,
  onRoot,
  onScale,
  onDegree,
  onChordSize,
  onSpread,
  onDirection,
  onRate,
  onCycle,
  onRegenerate,
  onEnabled,
  onOctave,
}: {
  state: GrooveState
  currentStep: number
  onRoot: (root: number) => void
  onScale: (scale: ScaleId) => void
  onDegree: (degree: number) => void
  onChordSize: (size: 3 | 4) => void
  onSpread: (spread: boolean) => void
  onDirection: (direction: ArpDirection) => void
  onRate: (rate: ArpRate) => void
  onCycle: (step: number) => void
  onRegenerate: () => void
  onEnabled: (enabled: boolean) => void
  onOctave: (octave: number) => void
}) {
  const scale = SCALE_INTERVALS[state.scale]
  const tones = chordMidis({
    rootPc: state.root,
    octave: state.arpOctave,
    scale,
    degree: state.chordDegree,
    toneCount: state.chordSize,
    spreadOctave: state.spreadOctave,
  })
  const degreeOptions = scale.map((interval, degree) => ({
    value: String(degree),
    label: `${romanForDegree(scale, degree)} ${noteName(state.root + interval)}`,
  }))

  return (
    <Panel
      title="Arp"
      action={
        <Toggle
          pressed={state.arpEnabled}
          onPressedChange={onEnabled}
          aria-label="Arpeggiator"
          size="sm"
        >
          {state.arpEnabled ? "On" : "Off"}
        </Toggle>
      }
    >
      <div className={cn("grid gap-4", !state.arpEnabled && "opacity-70")}>
        <div className="grid gap-3 sm:grid-cols-3">
          <ChoiceSelect
            label="Key"
            value={String(state.root)}
            options={NOTE_NAMES.map((name, index) => ({ value: String(index), label: name }))}
            onChange={(value) => onRoot(Number(value))}
          />
          <ChoiceSelect
            label="Scale"
            value={state.scale}
            options={SCALE_IDS.map((id) => ({ value: id, label: SCALE_LABELS[id] }))}
            onChange={onScale}
          />
          <ChoiceSelect
            label="Chord"
            value={String(state.chordDegree)}
            options={degreeOptions}
            onChange={(value) => onDegree(Number(value))}
          />
        </div>
        <p className="font-mono text-xs tracking-wide text-zinc-300">
          {tones.map((midi) => midiLabel(midi)).join("  ")}
          <span className="text-zinc-500"> · octave {state.arpOctave}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            value={[String(state.chordSize)]}
            onValueChange={(values) => {
              const next = values[0]
              if (next === "3" || next === "4") onChordSize(next === "3" ? 3 : 4)
            }}
            spacing={1}
          >
            <ToggleGroupItem value="3" aria-label="Triad">
              Triad
            </ToggleGroupItem>
            <ToggleGroupItem value="4" aria-label="Seventh chord">
              7th
            </ToggleGroupItem>
          </ToggleGroup>
          <Toggle pressed={state.spreadOctave} onPressedChange={onSpread} aria-label="Add octave" size="sm">
            Octave
          </Toggle>
          <Button type="button" size="sm" variant="outline" aria-label="Arp octave down" onClick={() => onOctave(state.arpOctave - 1)}>
            Oct −
          </Button>
          <Button type="button" size="sm" variant="outline" aria-label="Arp octave up" onClick={() => onOctave(state.arpOctave + 1)}>
            Oct +
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <ToggleGroup
            value={[state.direction]}
            onValueChange={(values) => {
              const next = values[0]
              if (next === "up" || next === "down" || next === "upDown") onDirection(next)
            }}
            spacing={1}
          >
            {ARP_DIRECTIONS.map((direction) => (
              <ToggleGroupItem key={direction} value={direction} aria-label={`${DIRECTION_LABELS[direction]} arpeggio`}>
                {DIRECTION_LABELS[direction]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ToggleGroup
            value={[String(state.rate)]}
            onValueChange={(values) => {
              const next = Number(values[0])
              if (next === 1 || next === 2 || next === 4) onRate(next)
            }}
            spacing={1}
          >
            {ARP_RATES.map((rate) => (
              <ToggleGroupItem key={rate} value={String(rate)} aria-label={`${RATE_LABELS[rate]} rate`}>
                {RATE_LABELS[rate]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button type="button" size="sm" variant="outline" onClick={onRegenerate}>
            Rewrite
          </Button>
        </div>
        <div className="grid gap-1">
          <span className="text-xs text-zinc-400">Step pattern. Click a step to cycle its chord tone.</span>
          <div className="grid grid-cols-[repeat(16,minmax(0,1fr))] gap-px">
            {state.arpSteps.map((cell, step) => {
              const label = cell === null ? "–" : midiLabel(tones[cell % tones.length] ?? tones[0] ?? 60)
              return (
                <button
                  key={step}
                  type="button"
                  aria-pressed={cell !== null}
                  aria-label={`Arp step ${step + 1}, ${cell === null ? "rest" : label}`}
                  onClick={() => onCycle(step)}
                  className={cn(
                    "h-11 min-w-0 rounded-[4px] border font-mono text-[9px] sm:text-[10px]",
                    cell === null ? "border-white/10 bg-zinc-950/80 text-zinc-600" : "step-on border-white/50 text-zinc-950",
                    step === currentStep && "ring-1 ring-white",
                  )}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </Panel>
  )
}
