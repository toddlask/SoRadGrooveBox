"use client"

import {
  useCallback,
  useEffect,
  useId,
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

const SEG_PATH: Record<string, string> = {
  a: "M2.2 1.2 H9.8 L8.8 2.6 H3.2 Z",
  b: "M9.6 2.8 L10.6 3.8 V9.1 L9.6 10.1 L8.6 9.1 V3.8 Z",
  c: "M9.6 10.7 L10.6 11.7 V17.1 L9.6 18.1 L8.6 17.1 V11.7 Z",
  d: "M2.2 18.8 H9.8 L8.8 17.4 H3.2 Z",
  e: "M1.4 10.7 L2.4 11.7 V17.1 L1.4 18.1 L0.4 17.1 V11.7 Z",
  f: "M1.4 2.8 L2.4 3.8 V9.1 L1.4 10.1 L0.4 9.1 V3.8 Z",
  g: "M2.4 9.4 H9.6 L8.8 10.4 H3.2 Z",
}

function Digit({ ch }: { ch: string }) {
  const on = SEGMENTS[ch] ?? ""
  return (
    <svg className="digit" viewBox="0 0 11 20" aria-hidden="true">
      {"abcdefg".split("").map((seg) => (
        <path
          key={seg}
          d={SEG_PATH[seg]}
          className={on.includes(seg) ? "seg on" : "seg"}
        />
      ))}
    </svg>
  )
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
        <Digit key={`${label}-${i}`} ch={ch} />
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
  const start = useRef({ pos: 0, value: 0, active: false })
  const onChangeRef = useRef(onChange)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    const move = (event: PointerEvent) => {
      if (!start.current.active) return
      const pos = axis === "y" ? event.clientY : event.clientX
      const delta = axis === "y" ? start.current.pos - pos : pos - start.current.pos
      onChangeRef.current(clamp(start.current.value + delta / span, 0, 1))
    }
    const up = () => {
      start.current.active = false
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    return () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
    }
  }, [axis, span])

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      event.preventDefault()
      start.current = {
        pos: axis === "y" ? event.clientY : event.clientX,
        value,
        active: true,
      }
    },
    [axis, value],
  )

  const onWheel = useCallback(
    (event: ReactWheelEvent<HTMLElement>) => {
      event.preventDefault()
      const delta = axis === "y" ? -event.deltaY : event.deltaX || -event.deltaY
      onChange(clamp(value + delta / 800, 0, 1))
    },
    [axis, onChange, value],
  )

  return { onPointerDown, onWheel }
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
  const gid = useId().replace(/:/g, "")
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
      >
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <defs>
            <radialGradient id={`${gid}-cap`} cx="32%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#f7f8fa" />
              <stop offset="42%" stopColor="#c5c9d0" />
              <stop offset="78%" stopColor="#8b9098" />
              <stop offset="100%" stopColor="#5c6168" />
            </radialGradient>
          </defs>
          <circle cx="20" cy="20" r="18.5" fill="#2a2d33" />
          <circle cx="20" cy="20" r="16.5" fill={`url(#${gid}-cap)`} />
          <circle cx="20" cy="20" r="16.5" fill="none" stroke="#eef0f3" strokeWidth="0.6" opacity="0.55" />
          <g transform={`rotate(${angle} 20 20)`}>
            <rect x="18.7" y="5.2" width="2.6" height="9.2" rx="1.1" fill="#1a1c20" />
          </g>
        </svg>
      </span>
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
        <svg className="wave-icon" viewBox="0 0 16 10" aria-hidden="true">
          <path d="M1 8 L5 2 L5 8 L9 2 L9 8 L15 2" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
        <svg className="wave-icon" viewBox="0 0 16 10" aria-hidden="true">
          <path d="M1 8 V2 H7 V8 H9 V2 H15 V8" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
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
