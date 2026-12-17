"use client"

import { useEffect, useId, useRef, useState, type ReactNode } from "react"

import { Input } from "@/components/ui/input"

import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"

export function LabeledSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  display: string
  onChange: (value: number) => void
}) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-zinc-300">{label}</span>
        <span className="font-mono text-[11px] text-zinc-400">{display}</span>
      </div>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onValueChange={(next) => {
          if (typeof next === "number") onChange(next)
        }}
      />
    </div>
  )
}

export function BpmField({
  bpm,
  onChange,
}: {
  bpm: number
  onChange: (bpm: number) => void
}) {
  const [text, setText] = useState(String(bpm))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(String(bpm))
  }, [bpm])

  function commit(raw: string) {
    const next = Number(raw)
    if (raw !== "" && next >= 60 && next <= 180) onChange(next)
  }

  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-medium text-zinc-300">BPM</span>
      <Input
        aria-label="Tempo in BPM"
        inputMode="numeric"
        min={60}
        max={180}
        value={text}
        onFocus={() => {
          focused.current = true
        }}
        onBlur={() => {
          focused.current = false
          const next = Number(text)
          if (next >= 60 && next <= 180) onChange(next)
          else setText(String(bpm))
        }}
        onChange={(event) => {
          const raw = event.target.value
          if (!/^\d{0,3}$/.test(raw)) return
          setText(raw)
          commit(raw)
        }}
      />
    </div>
  )
}

export function ChoiceSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  const labelId = useId()
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label id={labelId}>{label}</Label>
      <Select
        value={value}
        items={options.map((option) => ({ value: option.value, label: option.label }))}
        onValueChange={(next) => {
          if (typeof next !== "string") return
          const match = options.find((option) => option.value === next)
          if (match) onChange(match.value)
        }}
      >
        <SelectTrigger aria-labelledby={labelId} className="w-full min-w-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function Panel({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rack min-w-0 rounded-2xl p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-mono text-[11px] tracking-[0.22em] text-zinc-400 uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
