"use client"

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react"

import {
  BUTTONS,
  FACE_H,
  FACE_W,
  FADERS,
  KNOBS,
  READOUTS,
  SIDE_LABELS,
  type Box,
} from "@/lib/faceplate-map"

type NumMap = Record<string, number>
type BoolMap = Record<string, boolean>

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function boxStyle(box: Box): CSSProperties {
  return {
    left: box[0],
    top: box[1],
    width: box[2] - box[0] + 1,
    height: box[3] - box[1] + 1,
  }
}

function defaults() {
  const knobs: NumMap = {}
  const faders: NumMap = {}
  const buttons: BoolMap = {}
  const readouts: NumMap = {}
  for (const knob of KNOBS) knobs[knob.id] = knob.def
  for (const fader of FADERS) faders[fader.id] = fader.def
  for (const button of BUTTONS) buttons[button.id] = button.def
  for (const readout of READOUTS) readouts[readout.id] = readout.def
  return { knobs, faders, buttons, readouts }
}

const SEG: Record<string, string> = {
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

function Digits({ value, digits }: { value: number; digits: number }) {
  const text = String(Math.max(0, Math.round(value))).padStart(digits, "0").slice(-digits)
  return (
    <span className="px-digits">
      {text.split("").map((ch, i) => (
        <span key={i} className="px-digit">
          {"abcdefg".split("").map((seg) => (
            <i key={seg} className={`px-seg px-${seg}${SEG[ch]?.includes(seg) ? " on" : ""}`} />
          ))}
        </span>
      ))}
    </span>
  )
}

export function PixelRack() {
  const initial = useMemo(() => defaults(), [])
  const [knobs, setKnobs] = useState<NumMap>(initial.knobs)
  const [faders, setFaders] = useState<NumMap>(initial.faders)
  const [buttons, setButtons] = useState<BoolMap>(initial.buttons)
  const [readouts, setReadouts] = useState<NumMap>(initial.readouts)
  const [toast, setToast] = useState<string | null>(null)
  const [scale, setScale] = useState(1)
  const drag = useRef<{ id: string; kind: "knob" | "fader"; start: number; origin: number } | null>(
    null,
  )

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const active = drag.current
      if (!active) return
      const fader = FADERS.find((item) => item.id === active.id)
      const vertical = active.kind === "knob" || fader?.axis === "y"
      const pos = vertical ? event.clientY : event.clientX
      const delta = vertical ? active.start - pos : pos - active.start
      const next = clamp(active.origin + delta / (active.kind === "knob" ? 120 : 90), 0, 1)
      if (active.kind === "knob") setKnobs((current) => ({ ...current, [active.id]: next }))
      else setFaders((current) => ({ ...current, [active.id]: next }))
    }
    const up = () => {
      drag.current = null
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    return () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
    }
  }, [])

  useEffect(() => {
    const fit = () => {
      setScale(Math.min(window.innerWidth / FACE_W, window.innerHeight / FACE_H))
    }
    fit()
    window.addEventListener("resize", fit)
    return () => window.removeEventListener("resize", fit)
  }, [])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 1800)
    return () => window.clearTimeout(id)
  }, [toast])

  const reset = () => {
    const next = defaults()
    setKnobs(next.knobs)
    setFaders(next.faders)
    setButtons(next.buttons)
    setReadouts(next.readouts)
    setToast(null)
  }

  const toggleButton = (id: string) => {
    if (id === "silver") {
      setToast("Silver theme coming next — Dark pixel-exact preview")
      return
    }
    if (id === "dark") return
    if (id === "side-7") {
      reset()
      return
    }
    if (id.startsWith("side-")) {
      const index = Number(id.slice(5))
      setToast(`${SIDE_LABELS[index]} · UI-only preview`)
    }
    if (id === "bass1-back" || id === "bass2-back" || id === "bass1-step" || id === "bass2-step") {
      const readout = id.startsWith("bass1") ? "edit1" : "edit2"
      bump(readout, id.endsWith("back") ? -1 : 1)
      return
    }
    if (id === "bass1-clear" || id === "bass2-clear") {
      const prefix = id.startsWith("bass1") ? "bass1-" : "bass2-"
      setButtons((current) => {
        const next = { ...current }
        for (const key of Object.keys(next)) {
          if (key.startsWith(`${prefix}w`) || key.startsWith(`${prefix}b`)) next[key] = false
        }
        return next
      })
      return
    }
    const spec = BUTTONS.find((button) => button.id === id)
    if (!spec) return
    setButtons((current) => {
      const next = { ...current }
      if (spec.group) {
        for (const button of BUTTONS) {
          if (button.group === spec.group) next[button.id] = button.id === id
        }
      } else {
        next[id] = !current[id]
      }
      return next
    })
  }

  const bump = (id: string, delta: number) => {
    const spec = READOUTS.find((readout) => readout.id === id)
    if (!spec) return
    setReadouts((current) => ({
      ...current,
      [id]: clamp(current[id] + delta, spec.min, spec.max),
    }))
  }

  const onPointerDown = (
    event: ReactPointerEvent<HTMLElement>,
    id: string,
    kind: "knob" | "fader",
    origin: number,
  ) => {
    event.preventDefault()
    drag.current = {
      id,
      kind,
      start: kind === "knob" || FADERS.find((f) => f.id === id)?.axis === "y" ? event.clientY : event.clientX,
      origin,
    }
  }

  return (
    <div className="px-stage">
      <div className="px-shell" style={{ width: FACE_W * scale, height: FACE_H * scale }}>
        <div
          className="px-face"
          style={{ transform: `scale(${scale})` }}
        >
          <div className="px-plate" aria-hidden="true" />

          {KNOBS.map((knob) => {
            const dirty = Math.abs(knobs[knob.id] - knob.def) > 0.001
            const angle = (knobs[knob.id] - knob.def) * 270
            return (
              <button
                key={knob.id}
                type="button"
                className="px-hit px-knob"
                aria-label={knob.id}
                style={{
                  left: knob.cx - knob.r,
                  top: knob.cy - knob.r,
                  width: knob.r * 2,
                  height: knob.r * 2,
                }}
                onPointerDown={(event) => onPointerDown(event, knob.id, "knob", knobs[knob.id])}
                onWheel={(event) => {
                  event.preventDefault()
                  setKnobs((current) => ({
                    ...current,
                    [knob.id]: clamp(current[knob.id] - event.deltaY / 800, 0, 1),
                  }))
                }}
              >
                {dirty ? (
                  <span
                    className="px-knob-rot"
                    style={{
                      backgroundImage: "url(/faceplate-dark.png)",
                      backgroundPosition: `${-(knob.cx - knob.r)}px ${-(knob.cy - knob.r)}px`,
                      transform: `rotate(${angle}deg)`,
                    }}
                  />
                ) : null}
              </button>
            )
          })}

          {FADERS.map((fader) => {
            const dirty = Math.abs(faders[fader.id] - fader.def) > 0.001
            const capW = fader.cap[2] - fader.cap[0] + 1
            const capH = fader.cap[3] - fader.cap[1] + 1
            const travel =
              fader.axis === "y"
                ? fader.track[3] - fader.track[1] - capH
                : fader.track[2] - fader.track[0] - capW
            const pos = faders[fader.id] * travel
            const capLeft =
              fader.axis === "y" ? fader.cap[0] : fader.track[0] + pos
            const capTop =
              fader.axis === "y" ? fader.track[3] - capH - pos : fader.cap[1]
            return (
              <button
                key={fader.id}
                type="button"
                className="px-hit"
                aria-label={fader.id}
                style={boxStyle(fader.track)}
                onPointerDown={(event) => onPointerDown(event, fader.id, "fader", faders[fader.id])}
              >
                {dirty ? (
                  <>
                    <span className="px-cap-mask" style={boxStyle(fader.cap)} />
                    <span
                      className="px-cap"
                      style={{
                        left: capLeft - fader.track[0],
                        top: capTop - fader.track[1],
                        width: capW,
                        height: capH,
                        backgroundImage: "url(/faceplate-dark.png)",
                        backgroundPosition: `${-fader.cap[0]}px ${-fader.cap[1]}px`,
                      }}
                    />
                  </>
                ) : null}
              </button>
            )
          })}

          {BUTTONS.map((button) => {
            const on = buttons[button.id]
            const dirty = on !== button.def
            return (
              <button
                key={button.id}
                type="button"
                className="px-hit px-btn"
                aria-label={button.id}
                aria-pressed={on}
                data-dirty={dirty ? "true" : "false"}
                data-on={on ? "true" : "false"}
                style={boxStyle(button.box)}
                onClick={() => toggleButton(button.id)}
              />
            )
          })}

          {READOUTS.map((readout) => {
            const dirty = readouts[readout.id] !== readout.def
            return (
              <span key={readout.id}>
                <button
                  type="button"
                  className="px-hit"
                  aria-label={`${readout.id} minus`}
                  style={boxStyle(readout.minus)}
                  onClick={() => bump(readout.id, -1)}
                />
                <button
                  type="button"
                  className="px-hit"
                  aria-label={`${readout.id} plus`}
                  style={boxStyle(readout.plus)}
                  onClick={() => bump(readout.id, 1)}
                />
                {dirty ? (
                  <span className="px-readout" style={boxStyle(readout.box)}>
                    <Digits value={readouts[readout.id]} digits={readout.digits} />
                  </span>
                ) : null}
              </span>
            )
          })}
        </div>
      </div>
      {toast ? <div className="px-toast">{toast}</div> : null}
    </div>
  )
}
