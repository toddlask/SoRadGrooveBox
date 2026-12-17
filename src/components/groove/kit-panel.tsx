"use client"

import { useState } from "react"

import { LabeledSlider, Panel } from "@/components/groove/controls"
import { STEP_GRID, StepNumbers, StepPad } from "@/components/groove/steps"
import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/ui/toggle"
import { machineEnabled, type StudioAction } from "@/lib/music/studio"
import {
  PUNCH_VOICES,
  VOICE_LABELS,
  VOICE_SHORT,
  WARM_VOICES,
  type Hit,
  type KitPattern,
  type PatternId,
  type PunchVoice,
  type StudioState,
  type VoiceSetting,
  type WarmVoice,
} from "@/lib/music/types"

export function KitPanel({
  kind,
  state,
  currentStep,
  canPaste,
  canUndo,
  onChange,
  onCopy,
  onPaste,
  onUndo,
}: {
  kind: "warm" | "punch"
  state: StudioState
  currentStep: number
  canPaste: boolean
  canUndo: boolean
  onChange: (action: StudioAction) => void
  onCopy: () => void
  onPaste: () => void
  onUndo: () => void
}) {
  if (kind === "warm") {
    return (
      <KitBody
        title="Warm kit"
        blurb="Deep synthesized drums."
        voices={WARM_VOICES}
        machine={state.warm}
        enabled={machineEnabled(state, "warm")}
        currentStep={currentStep}
        canPaste={canPaste}
        canUndo={canUndo}
        onEnabled={(enabled) => onChange({ type: "machine-enabled", machine: "warm", enabled })}
        onCycle={(voice, step) => onChange({ type: "cycle-warm", voice, step })}
        onVoice={(voice, patch) => onChange({ type: "voice-warm", voice, patch })}
        onAccent={(step) => onChange({ type: "toggle-accent", kit: "warm", step })}
        onShuffle={(shuffle) => onChange({ type: "kit-shuffle", kit: "warm", shuffle })}
        onDuplicate={() => onChange({ type: "duplicate-pattern", machine: "warm" })}
        onClear={() => onChange({ type: "clear-pattern", machine: "warm" })}
        onCopy={onCopy}
        onPaste={onPaste}
        onUndo={onUndo}
      />
    )
  }
  return (
    <KitBody
      title="Punch kit"
      blurb="Tight synthesized drums."
      voices={PUNCH_VOICES}
      machine={state.punch}
      enabled={machineEnabled(state, "punch")}
      currentStep={currentStep}
      canPaste={canPaste}
      canUndo={canUndo}
      onEnabled={(enabled) => onChange({ type: "machine-enabled", machine: "punch", enabled })}
      onCycle={(voice, step) => onChange({ type: "cycle-punch", voice, step })}
      onVoice={(voice, patch) => onChange({ type: "voice-punch", voice, patch })}
      onAccent={(step) => onChange({ type: "toggle-accent", kit: "punch", step })}
      onShuffle={(shuffle) => onChange({ type: "kit-shuffle", kit: "punch", shuffle })}
      onDuplicate={() => onChange({ type: "duplicate-pattern", machine: "punch" })}
      onClear={() => onChange({ type: "clear-pattern", machine: "punch" })}
      onCopy={onCopy}
      onPaste={onPaste}
      onUndo={onUndo}
    />
  )
}

function KitBody<V extends WarmVoice | PunchVoice>({
  title,
  blurb,
  voices,
  machine,
  enabled,
  currentStep,
  canPaste,
  canUndo,
  onEnabled,
  onCycle,
  onVoice,
  onAccent,
  onShuffle,
  onDuplicate,
  onClear,
  onCopy,
  onPaste,
  onUndo,
}: {
  title: string
  blurb: string
  voices: readonly V[]
  machine: { selected: PatternId; patterns: Record<PatternId, KitPattern<V>>; voices: Record<V, VoiceSetting> }
  enabled: boolean
  currentStep: number
  canPaste: boolean
  canUndo: boolean
  onEnabled: (enabled: boolean) => void
  onCycle: (voice: V, step: number) => void
  onVoice: (voice: V, patch: Partial<VoiceSetting>) => void
  onAccent: (step: number) => void
  onShuffle: (shuffle: boolean) => void
  onDuplicate: () => void
  onClear: () => void
  onCopy: () => void
  onPaste: () => void
  onUndo: () => void
}) {
  const [voice, setVoice] = useState<V>(voices[0] as V)
  const pattern = machine.patterns[machine.selected]
  const setting = machine.voices[voice]
  if (!pattern || !setting) return null

  return (
    <Panel
      title={title}
      action={
        <Toggle size="sm" variant="outline" pressed={enabled} onPressedChange={onEnabled} aria-label={`${title} on`}>
          {enabled ? "On" : "Off"}
        </Toggle>
      }
    >
      <div className="grid gap-4">
        <p className="text-xs text-zinc-500">
          {blurb} Pattern {machine.selected}
          {pattern.shuffle ? " · shuffle" : " · straight"}. Click a step to cycle off, soft, and hard.
        </p>
        <div className="flex flex-wrap gap-1">
          <Button type="button" size="sm" variant="outline" onClick={onCopy}>
            Copy
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={!canPaste} onClick={onPaste}>
            Paste
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onDuplicate}>
            Duplicate
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onClear}>
            Clear
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={!canUndo} onClick={onUndo}>
            Undo
          </Button>
          <Toggle
            size="sm"
            variant="outline"
            pressed={pattern.shuffle}
            onPressedChange={onShuffle}
            aria-label="Shuffle this drum pattern"
          >
            Shuffle
          </Toggle>
        </div>
        <div className="overflow-x-auto">
          <div className="grid gap-1">
            <StepNumbers currentStep={currentStep} />
            {voices.map((id) => (
              <VoiceRow
                key={id}
                id={id}
                hits={pattern.lanes[id]}
                muted={machine.voices[id].mute}
                currentStep={currentStep}
                onMute={(mute) => onVoice(id, { mute })}
                onCycle={(step) => {
                  setVoice(id)
                  onCycle(id, step)
                }}
              />
            ))}
            <div className={STEP_GRID}>
              <span className="self-center text-center font-mono text-[10px] text-zinc-400">AC</span>
              {pattern.accents.map((accent, step) => (
                <StepPad
                  key={step}
                  pressed={accent}
                  current={step === currentStep}
                  ariaLabel={`Accent step ${step + 1}`}
                  onClick={() => onAccent(step)}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <LabeledSlider
            label={`${VOICE_LABELS[voice]} level`}
            min={0}
            max={100}
            step={1}
            value={setting.level}
            display={String(setting.level)}
            onChange={(level) => onVoice(voice, { level })}
          />
          <LabeledSlider
            label={`${VOICE_LABELS[voice]} tune`}
            min={-12}
            max={12}
            step={1}
            value={setting.tune}
            display={`${setting.tune} st`}
            onChange={(tune) => onVoice(voice, { tune })}
          />
          <LabeledSlider
            label={`${VOICE_LABELS[voice]} decay`}
            min={0}
            max={100}
            step={1}
            value={setting.decay}
            display={String(setting.decay)}
            onChange={(decay) => onVoice(voice, { decay })}
          />
        </div>
      </div>
    </Panel>
  )
}

function VoiceRow<V extends WarmVoice | PunchVoice>({
  id,
  hits,
  muted,
  currentStep,
  onMute,
  onCycle,
}: {
  id: V
  hits: Hit[]
  muted: boolean
  currentStep: number
  onMute: (mute: boolean) => void
  onCycle: (step: number) => void
}) {
  return (
    <div className={STEP_GRID}>
      <Toggle
        size="sm"
        pressed={muted}
        onPressedChange={onMute}
        aria-label={`Mute ${VOICE_LABELS[id]}`}
        className="h-8 w-full px-0 font-mono text-[10px] sm:h-9"
      >
        {VOICE_SHORT[id]}
      </Toggle>
      {hits.map((hit, step) => (
        <StepPad
          key={step}
          pressed={hit !== "off"}
          soft={hit === "soft"}
          current={step === currentStep}
          ariaLabel={`${VOICE_LABELS[id]} step ${step + 1}`}
          onClick={() => onCycle(step)}
        />
      ))}
    </div>
  )
}
