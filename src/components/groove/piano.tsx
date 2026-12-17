"use client"

import { useRef } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { midiLabel, rootMidi } from "@/lib/music/harmony"

export const COMPUTER_KEYS: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
}

const WHITE_KEYS = [
  { semi: 0, hint: "A" },
  { semi: 2, hint: "S" },
  { semi: 4, hint: "D" },
  { semi: 5, hint: "F" },
  { semi: 7, hint: "G" },
  { semi: 9, hint: "H" },
  { semi: 11, hint: "J" },
  { semi: 12, hint: "K" },
] as const

const BLACK_KEYS = [
  { semi: 1, hint: "W", after: 0 },
  { semi: 3, hint: "E", after: 1 },
  { semi: 6, hint: "T", after: 3 },
  { semi: 8, hint: "Y", after: 4 },
  { semi: 10, hint: "U", after: 5 },
] as const

export function Piano({
  octave,
  held,
  onOctave,
  onNoteOn,
  onNoteOff,
}: {
  octave: number
  held: ReadonlySet<number>
  onOctave: (octave: number) => void
  onNoteOn: (midi: number) => void
  onNoteOff: (midi: number) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, number>())
  const base = rootMidi(0, octave)

  function midiAt(clientX: number, clientY: number): number | null {
    const element = document.elementFromPoint(clientX, clientY)
    const key = element?.closest<HTMLElement>("[data-midi]")
    if (!key || !rootRef.current?.contains(key)) return null
    const midi = Number(key.dataset.midi)
    return Number.isFinite(midi) ? midi : null
  }

  function movePointer(pointerId: number, midi: number | null) {
    const previous = pointers.current.get(pointerId)
    if (previous === midi) return
    if (previous !== undefined) onNoteOff(previous)
    if (midi === null) pointers.current.delete(pointerId)
    else {
      pointers.current.set(pointerId, midi)
      onNoteOn(midi)
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-zinc-400">Octave {octave}</span>
        <div className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Octave down"
            onClick={() => onOctave(octave - 1)}
          >
            Z −
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Octave up"
            onClick={() => onOctave(octave + 1)}
          >
            X +
          </Button>
        </div>
      </div>
      <div
        ref={rootRef}
        className="relative touch-none select-none"
        onPointerDown={(event) => {
          const target = event.currentTarget
          if (!target.hasPointerCapture(event.pointerId)) {
            try {
              target.setPointerCapture(event.pointerId)
            } catch {
              // The pointer can already be inactive if the gesture ended.
            }
          }
          movePointer(event.pointerId, midiAt(event.clientX, event.clientY))
        }}
        onPointerMove={(event) => {
          if (!pointers.current.has(event.pointerId)) return
          movePointer(event.pointerId, midiAt(event.clientX, event.clientY))
        }}
        onPointerUp={(event) => movePointer(event.pointerId, null)}
        onPointerCancel={(event) => movePointer(event.pointerId, null)}
      >
        <div className="flex h-28 gap-px sm:h-36">
          {WHITE_KEYS.map((key) => {
            const midi = base + key.semi
            const pressed = held.has(midi)
            return (
              <button
                key={key.semi}
                type="button"
                data-midi={midi}
                aria-label={midiLabel(midi)}
                aria-pressed={pressed}
                onKeyDown={(event) => {
                  if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return
                  event.preventDefault()
                  onNoteOn(midi)
                }}
                onKeyUp={(event) => {
                  if (event.key === "Enter" || event.key === " ") onNoteOff(midi)
                }}
                className={cn(
                  "relative h-full min-w-0 flex-1 rounded-b-md border text-zinc-800",
                  pressed
                    ? "border-white bg-white shadow-[0_0_16px_rgba(255,255,255,0.55)]"
                    : "border-zinc-300 bg-gradient-to-b from-zinc-100 to-zinc-400",
                )}
              >
                <span className="absolute inset-x-0 bottom-1 text-center font-mono text-[9px] opacity-60 sm:text-[10px]">
                  {key.hint}
                </span>
              </button>
            )
          })}
        </div>
        {BLACK_KEYS.map((key) => {
          const midi = base + key.semi
          const pressed = held.has(midi)
          return (
            <button
              key={key.semi}
              type="button"
              data-midi={midi}
              aria-label={midiLabel(midi)}
              aria-pressed={pressed}
              onKeyDown={(event) => {
                if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return
                event.preventDefault()
                onNoteOn(midi)
              }}
              onKeyUp={(event) => {
                if (event.key === "Enter" || event.key === " ") onNoteOff(midi)
              }}
              style={{ left: `${((key.after + 1) / WHITE_KEYS.length) * 100}%` }}
              className={cn(
                "absolute top-0 z-10 h-[58%] w-[7.5%] -translate-x-1/2 rounded-b-md border",
                pressed
                  ? "border-zinc-200 bg-zinc-300 text-zinc-950 shadow-[0_0_14px_rgba(255,255,255,0.45)]"
                  : "border-zinc-700 bg-gradient-to-b from-zinc-700 to-zinc-950 text-zinc-300",
              )}
            >
              <span className="absolute inset-x-0 bottom-1 text-center font-mono text-[8px]">{key.hint}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
