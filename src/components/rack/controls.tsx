"use client"

import {
  useCallback,
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type WheelEvent as ReactWheelEvent,
} from "react"

import { clamp } from "@/lib/rack"

const SEGMENTS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
}

export function SevenSeg({
  value,
  digits,
  label,
}: {
  value: number
  digits: number
  label: string
}) {
  const text = String(Math.max(0, Math.round(value)))
    .padStart(digits, "0")
    .slice(-digits)
  return (
    <div className="seven" role="status" aria-label={`${label} ${text}`}>
      {text.split("").map((ch, i) => (
        <span key={`${label}-${i}`} className="digit">
          {"abcdefg".split("").map((seg) => (
            <i
              key={seg}
              className={`seg seg-${seg}${SEGMENTS[ch]?.includes(seg) ? " on" : ""}`}
            />
          ))}
        </span>
      ))}
    </div>
  )
}

export function Led({ on, bar = false }: { on: boolean; bar?: boolean }) {
  return <span className={bar ? "led-bar" : "led"} data-on={on ? "true" : "false"} />
}

export function HwButton({
  children,
  on,
  onClick,
  className = "",
  title,
}: {
  children: ReactNode
  on?: boolean
  onClick?: () => void
  className?: string
  title?: string
}) {
  return (
    <button
      type="button"
      className={`hw-btn ${className}`.trim()}
      aria-pressed={on}
      data-on={on ? "true" : "false"}
      title={title}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

export function Stepper({
  label,
  value,
  digits,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  digits: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <div className="stepper">
      <span className="silk">{label}</span>
      <div className="stepper-row">
        <HwButton className="tiny" onClick={() => onChange(clamp(value - 1, min, max))}>
          −
        </HwButton>
        <SevenSeg value={value} digits={digits} label={label} />
        <HwButton className="tiny" onClick={() => onChange(clamp(value + 1, min, max))}>
          +
        </HwButton>
      </div>
    </div>
  )
}

function useDragValue(
  value: number,
  onChange: (value: number) => void,
  axis: "x" | "y",
  span: number,
) {
  const start = useRef({ pos: 0, value: 0 })

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      start.current = {
        pos: axis === "y" ? event.clientY : event.clientX,
        value,
      }
    },
    [axis, value],
  )

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
      const pos = axis === "y" ? event.clientY : event.clientX
      const delta = axis === "y" ? start.current.pos - pos : pos - start.current.pos
      onChange(clamp(start.current.value + delta / span, 0, 1))
    },
    [axis, onChange, span],
  )

  const onWheel = useCallback(
    (event: ReactWheelEvent<HTMLElement>) => {
      event.preventDefault()
      const delta = axis === "y" ? -event.deltaY : event.deltaX || -event.deltaY
      onChange(clamp(value + delta / 800, 0, 1))
    },
    [axis, onChange, value],
  )

  return { onPointerDown, onPointerMove, onWheel }
}

export function Knob({
  label,
  value,
  onChange,
  size = "md",
}: {
  label: string
  value: number
  onChange: (value: number) => void
  size?: "sm" | "md" | "lg"
}) {
  const drag = useDragValue(value, onChange, "y", 110)
  const angle = -135 + value * 270
  return (
    <label className={`knob knob-${size}`}>
      <span className="silk">{label}</span>
      <span
        className="knob-dial"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        style={{ "--angle": `${angle}deg` } as CSSProperties}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowRight") {
            event.preventDefault()
            onChange(clamp(value + 0.04, 0, 1))
          }
          if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
            event.preventDefault()
            onChange(clamp(value - 0.04, 0, 1))
          }
        }}
        {...drag}
      />
    </label>
  )
}

export function Fader({
  label,
  value,
  onChange,
  orientation,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  orientation: "x" | "y"
}) {
  const drag = useDragValue(value, onChange, orientation, orientation === "y" ? 92 : 70)
  return (
    <label className={`fader fader-${orientation}`}>
      {label ? <span className="silk">{label}</span> : null}
      <span
        className="fader-track"
        role="slider"
        tabIndex={0}
        aria-label={label || "Fader"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        style={{ "--pos": `${value * 100}%` } as CSSProperties}
        {...drag}
      >
        <i className="fader-cap" />
      </span>
    </label>
  )
}

export function SlideSwitch({
  value,
  onChange,
}: {
  value: "saw" | "square"
  onChange: (value: "saw" | "square") => void
}) {
  return (
    <div className="wave">
      <span className="silk">WAVEFORM</span>
      <button
        type="button"
        className="wave-switch"
        aria-label="Waveform"
        data-wave={value}
        onClick={() => onChange(value === "saw" ? "square" : "saw")}
      >
        <span className="wave-icon saw" />
        <span className="wave-icon square" />
        <i className="wave-thumb" />
      </button>
    </div>
  )
}

export function Pad({
  on,
  playhead,
  onClick,
  label,
}: {
  on: boolean
  playhead?: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      className="pad"
      aria-label={label}
      aria-pressed={on}
      data-on={on ? "true" : "false"}
      data-playhead={playhead ? "true" : "false"}
      onClick={onClick}
    />
  )
}
