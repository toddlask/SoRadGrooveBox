"use client"

import { Menu, Play, Repeat, Square } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import {
  GLOBAL_PRESETS,
  KIT_PIECES,
  NOTES,
  PATTERNS,
  STEPS,
  TRACK_PRESETS,
  WAVEFORMS,
  clamp,
  createStudio,
  randomBits,
  randomNote,
  type DrumTrack,
  type KitPiece,
  type PatternId,
  type StudioState,
  type SynthId,
  type SynthTrack,
  type TrackId,
  type Waveform,
} from "@/lib/studio"

const TRACKS: { id: TrackId; title: string }[] = [
  { id: "drums", title: "Drums" },
  { id: "bass", title: "Bass" },
  { id: "synth1", title: "Synth I" },
  { id: "synth2", title: "Synth II" },
]

function DiceIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="1.5" width="13" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="5" cy="5" r="1.1" fill="currentColor" />
      <circle cx="11" cy="5" r="1.1" fill="currentColor" />
      <circle cx="8" cy="8" r="1.1" fill="currentColor" />
      <circle cx="5" cy="11" r="1.1" fill="currentColor" />
      <circle cx="11" cy="11" r="1.1" fill="currentColor" />
    </svg>
  )
}

function Meter({
  count,
  lit,
  horizontal = false,
}: {
  count: number
  lit: number
  horizontal?: boolean
}) {
  return (
    <div className={horizontal || count === 24 ? "meter meter-h" : "meter meter-v"} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} data-on={i < lit ? "true" : "false"} />
      ))}
    </div>
  )
}

function Slider({
  label,
  value,
  min,
  max,
  onChange,
  className = "",
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  className?: string
}) {
  const fill = ((value - min) / (max - min)) * 100
  return (
    <label className={`slider ${className}`.trim()}>
      <span className="slider-meta">
        <span>{label}</span>
        <span>{value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        style={{ ["--fill" as string]: `${fill}%` }}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}

function VerticalFader({
  label,
  value,
  height,
  onChange,
}: {
  label: string
  value: number
  height: number
  onChange: (value: number) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)

  const setFromClientY = (clientY: number) => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.height === 0) return
    const ratio = 1 - (clientY - rect.top) / rect.height
    onChange(clamp(Math.round(ratio * 100), 0, 100))
  }

  useEffect(() => {
    const move = (event: PointerEvent) => {
      if (!trackRef.current?.dataset.drag) return
      const rect = trackRef.current.getBoundingClientRect()
      if (rect.height === 0) return
      const ratio = 1 - (event.clientY - rect.top) / rect.height
      onChange(clamp(Math.round(ratio * 100), 0, 100))
    }
    const up = () => {
      if (trackRef.current) delete trackRef.current.dataset.drag
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    return () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
    }
  }, [onChange])

  return (
    <div
      ref={trackRef}
      className="vfader"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      style={{ height }}
      onPointerDown={(event) => {
        event.preventDefault()
        if (trackRef.current) trackRef.current.dataset.drag = "true"
        setFromClientY(event.clientY)
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowUp" || event.key === "ArrowRight") {
          event.preventDefault()
          onChange(clamp(value + 1, 0, 100))
        }
        if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
          event.preventDefault()
          onChange(clamp(value - 1, 0, 100))
        }
      }}
    >
      <i className="vfader-fill" style={{ height: `${value}%` }} />
      <i className="vfader-thumb" style={{ bottom: `calc(${value}% - 7px)` }} />
    </div>
  )
}

export function Groovebox() {
  const [state, setState] = useState<StudioState>(createStudio)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!state.playing) return
    const ms = Math.max(40, 60000 / state.bpm / 4)
    const id = window.setInterval(() => {
      setState((current) => {
        const next = current.playhead + 1
        if (next >= STEPS && !current.loop) {
          return { ...current, playing: false, playhead: 0 }
        }
        return { ...current, playhead: next % STEPS }
      })
    }, ms)
    return () => window.clearInterval(id)
  }, [state.playing, state.bpm, state.loop])

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    window.addEventListener("mousedown", close)
    return () => window.removeEventListener("mousedown", close)
  }, [])

  const patch = (partial: Partial<StudioState>) => setState((current) => ({ ...current, ...partial }))

  const updateDrums = (updater: (track: DrumTrack) => DrumTrack) =>
    setState((current) => ({ ...current, drums: updater(current.drums) }))

  const updateSynth = (id: SynthId, updater: (track: SynthTrack) => SynthTrack) =>
    setState((current) => ({ ...current, [id]: updater(current[id]) }))

  const resetAllPatterns = () => {
    const fresh = createStudio()
    setState((current) => ({
      ...current,
      drums: { ...current.drums, patterns: fresh.drums.patterns, kit: "Kick", pattern: "A1" },
      bass: { ...current.bass, patterns: fresh.bass.patterns, pattern: "A1" },
      synth1: { ...current.synth1, patterns: fresh.synth1.patterns, pattern: "A1" },
      synth2: { ...current.synth2, patterns: fresh.synth2.patterns, pattern: "A1" },
    }))
    setMenuOpen(false)
  }

  const clearAllSteps = () => {
    const clearDrum = (track: DrumTrack): DrumTrack => {
      const patterns = { ...track.patterns }
      for (const id of PATTERNS) {
        const voices = { ...patterns[id].voices }
        for (const piece of KIT_PIECES) {
          voices[piece] = {
            ...voices[piece],
            steps: Array.from({ length: STEPS }, () => false),
            accents: Array.from({ length: STEPS }, () => false),
          }
        }
        patterns[id] = { voices }
      }
      return { ...track, patterns }
    }
    const clearSynth = (track: SynthTrack): SynthTrack => {
      const patterns = { ...track.patterns }
      for (const id of PATTERNS) {
        patterns[id] = {
          steps: Array.from({ length: STEPS }, () => false),
          notes: Array.from({ length: STEPS }, () => "C"),
          ties: Array.from({ length: STEPS - 1 }, () => false),
        }
      }
      return { ...track, patterns }
    }
    setState((current) => ({
      ...current,
      drums: clearDrum(current.drums),
      bass: clearSynth(current.bass),
      synth1: clearSynth(current.synth1),
      synth2: clearSynth(current.synth2),
    }))
    setMenuOpen(false)
  }

  const resetAllSliders = () => {
    setState((current) => ({
      ...current,
      volume: 80,
      drums: {
        ...current.drums,
        swing: 0,
        volume: 80,
        patterns: mapDrumParams(current.drums),
      },
      bass: resetSynthSliders(current.bass),
      synth1: resetSynthSliders(current.synth1),
      synth2: resetSynthSliders(current.synth2),
    }))
    setMenuOpen(false)
  }

  const masterLit = state.playing ? Math.round((state.volume / 100) * 18) : 0

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <strong className="brand">SoRad Groovebox</strong>
          <select
            className="select select-global"
            aria-label="Global preset"
            value={state.preset}
            onChange={(event) => patch({ preset: event.target.value })}
          >
            {GLOBAL_PRESETS.map((preset) => (
              <option key={preset}>{preset}</option>
            ))}
          </select>
          <div className="transport">
            <button
              type="button"
              className="icon-btn"
              aria-label="Loop"
              aria-pressed={state.loop}
              data-on={state.loop ? "true" : "false"}
              onClick={() => patch({ loop: !state.loop })}
            >
              <Repeat size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Play"
              aria-pressed={state.playing}
              data-on={state.playing ? "true" : "false"}
              onClick={() => patch({ playing: true })}
            >
              <Play size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Stop"
              onClick={() => patch({ playing: false, playhead: 0 })}
            >
              <Square size={14} />
            </button>
          </div>
          <div className="bpm">
            <button type="button" aria-label="Decrease BPM" onClick={() => patch({ bpm: clamp(state.bpm - 1, 60, 200) })}>
              &lt;
            </button>
            <input
              aria-label="BPM"
              type="number"
              min={60}
              max={200}
              value={state.bpm}
              onChange={(event) => patch({ bpm: clamp(Number(event.target.value) || 60, 60, 200) })}
            />
            <span>BPM</span>
            <button type="button" aria-label="Increase BPM" onClick={() => patch({ bpm: clamp(state.bpm + 1, 60, 200) })}>
              &gt;
            </button>
          </div>
          <div className="master">
            <Slider label="Volume" value={state.volume} min={0} max={100} onChange={(volume) => patch({ volume })} />
            <Meter count={24} lit={masterLit} />
          </div>
          <div className="menu" ref={menuRef}>
            <button
              type="button"
              className="icon-btn menu-btn"
              aria-label="Menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Menu size={16} />
            </button>
            {menuOpen ? (
              <div className="menu-pop" role="menu">
                <button type="button" role="menuitem" onClick={resetAllPatterns}>
                  Reset All Patterns
                </button>
                <button type="button" role="menuitem" onClick={clearAllSteps}>
                  Clear All Steps
                </button>
                <button type="button" role="menuitem" onClick={resetAllSliders}>
                  Reset All Sliders
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="tracks">
        {TRACKS.map((track) =>
          track.id === "drums" ? (
            <DrumCard
              key={track.id}
              track={state.drums}
              playhead={state.playing ? state.playhead : -1}
              playing={state.playing}
              onChange={updateDrums}
            />
          ) : (
            <SynthCard
              key={track.id}
              id={track.id}
              title={track.title}
              track={state[track.id]}
              playhead={state.playing ? state.playhead : -1}
              playing={state.playing}
              onChange={(updater) => updateSynth(track.id as SynthId, updater)}
            />
          ),
        )}
      </main>

      <footer className="site-footer">
        <div className="site-footer-card">
          <div className="site-footer-brand">
            <img
              src="/sonic-radiation-logo.webp"
              alt="Sonic Radiation"
              className="site-footer-logo"
              width={64}
              height={64}
            />
            <div>
              <strong>SoRad Groovebox</strong>
              <p>Built using A.I. by Sonic Radiation, Grok Bot and Grok Build 2026</p>
            </div>
          </div>
          <a
            className="site-footer-link"
            href="https://www.sonicradiation.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            sonicradiation.com
          </a>
        </div>
      </footer>
    </div>
  )
}

function mapDrumParams(track: DrumTrack): DrumTrack["patterns"] {
  const patterns = { ...track.patterns }
  for (const id of PATTERNS) {
    const voices = { ...patterns[id].voices }
    for (const piece of KIT_PIECES) {
      voices[piece] = { ...voices[piece], level: 80, tune: 0, decay: 50 }
    }
    patterns[id] = { voices }
  }
  return patterns
}

function resetSynthSliders(track: SynthTrack): SynthTrack {
  return {
    ...track,
    swing: 0,
    volume: 80,
    tune: 0,
    cutoff: 28,
    resonance: 0,
    envMod: 28,
    decay: 10,
  }
}

function TrackChrome({
  title,
  preset,
  presets,
  pattern,
  swing,
  mute,
  solo,
  volume,
  meter,
  faderHeight,
  onPreset,
  onPattern,
  onDice,
  onSwing,
  onMute,
  onSolo,
  onVolume,
  children,
}: {
  title: string
  preset: string
  presets: readonly string[]
  pattern: PatternId
  swing: number
  mute: boolean
  solo: boolean
  volume: number
  meter: number
  faderHeight: number
  onPreset: (preset: string) => void
  onPattern: (pattern: PatternId) => void
  onDice: () => void
  onSwing: (swing: number) => void
  onMute: () => void
  onSolo: () => void
  onVolume: (volume: number) => void
  children: ReactNode
}) {
  return (
    <section className={title === "Drums" ? "card card-drums" : "card"}>
      <div className="card-main">
        <h2>{title}</h2>
        <div className="control-row">
          <div className="control-left">
            <select className="select select-track" aria-label={`${title} preset`} value={preset} onChange={(event) => onPreset(event.target.value)}>
              {presets.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <span className="row-label">Pattern</span>
            <div className="pattern-btns">
              {PATTERNS.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="sq"
                  aria-pressed={pattern === id}
                  data-on={pattern === id ? "true" : "false"}
                  onClick={() => onPattern(id)}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="sq dice" aria-label={`${title} randomize`} onClick={onDice}>
            <DiceIcon />
          </button>
          <div className="control-right">
            <Slider className="swing" label="Swing" value={swing} min={0} max={100} onChange={onSwing} />
            <button type="button" className="pill mute" aria-pressed={mute} data-on={mute ? "true" : "false"} onClick={onMute}>
              Mute
            </button>
            <button type="button" className="pill mute" aria-pressed={solo} data-on={solo ? "true" : "false"} onClick={onSolo}>
              Solo
            </button>
          </div>
        </div>
        {children}
      </div>
      <aside className="strip">
        <span className="strip-label">Volume</span>
        <div className="strip-mid">
          <VerticalFader label={`${title} volume`} value={volume} height={faderHeight} onChange={onVolume} />
          <Meter count={16} lit={meter} />
        </div>
        <b>{volume}</b>
        <div className="strip-phone">
          <Slider label="Volume" value={volume} min={0} max={100} onChange={onVolume} />
          <Meter count={16} lit={meter} horizontal />
        </div>
      </aside>
    </section>
  )
}

function DrumCard({
  track,
  playhead,
  playing,
  onChange,
}: {
  track: DrumTrack
  playhead: number
  playing: boolean
  onChange: (updater: (track: DrumTrack) => DrumTrack) => void
}) {
  const voice = track.patterns[track.pattern].voices[track.kit]
  const setVoice = (patch: Partial<typeof voice>) =>
    onChange((current) => {
      const pattern = current.patterns[current.pattern]
      return {
        ...current,
        patterns: {
          ...current.patterns,
          [current.pattern]: {
            voices: {
              ...pattern.voices,
              [current.kit]: { ...pattern.voices[current.kit], ...patch },
            },
          },
        },
      }
    })

  return (
    <TrackChrome
      title="Drums"
      preset={track.preset}
      presets={TRACK_PRESETS.drums}
      pattern={track.pattern}
      swing={track.swing}
      mute={track.mute}
      solo={track.solo}
      volume={track.volume}
      meter={playing && !track.mute ? Math.round(track.volume / 8) : 0}
      faderHeight={180}
      onPreset={(preset) => onChange((current) => ({ ...current, preset }))}
      onPattern={(pattern) => onChange((current) => ({ ...current, pattern }))}
      onDice={() =>
        setVoice({
          steps: randomBits(),
          accents: randomBits(),
        })
      }
      onSwing={(swing) => onChange((current) => ({ ...current, swing }))}
      onMute={() => onChange((current) => ({ ...current, mute: !current.mute }))}
      onSolo={() => onChange((current) => ({ ...current, solo: !current.solo }))}
      onVolume={(volume) => onChange((current) => ({ ...current, volume }))}
    >
      <div className="choice-row">
        <span className="row-label">Kit Piece</span>
        {KIT_PIECES.map((piece) => (
          <button
            key={piece}
            type="button"
            className="pill"
            aria-pressed={track.kit === piece}
            data-on={track.kit === piece ? "true" : "false"}
            onClick={() => onChange((current) => ({ ...current, kit: piece as KitPiece }))}
          >
            {piece}
          </button>
        ))}
      </div>
      <div className="slider-grid three">
        <Slider label="Level" value={voice.level} min={0} max={100} onChange={(level) => setVoice({ level })} />
        <Slider label="Tune" value={voice.tune} min={-12} max={12} onChange={(tune) => setVoice({ tune })} />
        <Slider label="Decay" value={voice.decay} min={0} max={100} onChange={(decay) => setVoice({ decay })} />
      </div>
      <div className="seq">
        {voice.steps.map((on, i) => (
          <div key={i} className="seq-step">
            <button
              type="button"
              className="accent"
              aria-label={`Accent ${i + 1}`}
              aria-pressed={voice.accents[i]}
              data-on={voice.accents[i] ? "true" : "false"}
              onClick={() =>
                setVoice({
                  accents: voice.accents.map((value, index) => (index === i ? !value : value)),
                })
              }
            />
            <button
              type="button"
              className="pad"
              aria-label={`Drums step ${i + 1}`}
              aria-pressed={on}
              data-on={on ? "true" : "false"}
              data-playhead={playhead === i ? "true" : "false"}
              onClick={() =>
                setVoice({
                  steps: voice.steps.map((value, index) => (index === i ? !value : value)),
                })
              }
            />
            <span className="step-num">{i + 1}</span>
          </div>
        ))}
      </div>
    </TrackChrome>
  )
}

function SynthCard({
  id,
  title,
  track,
  playhead,
  playing,
  onChange,
}: {
  id: SynthId
  title: string
  track: SynthTrack
  playhead: number
  playing: boolean
  onChange: (updater: (track: SynthTrack) => SynthTrack) => void
}) {
  const pattern = track.patterns[track.pattern]
  const setPattern = (patch: Partial<typeof pattern>) =>
    onChange((current) => ({
      ...current,
      patterns: {
        ...current.patterns,
        [current.pattern]: { ...current.patterns[current.pattern], ...patch },
      },
    }))

  return (
    <TrackChrome
      title={title}
      preset={track.preset}
      presets={TRACK_PRESETS[id]}
      pattern={track.pattern}
      swing={track.swing}
      mute={track.mute}
      solo={track.solo}
      volume={track.volume}
      meter={playing && !track.mute ? Math.round(track.volume / 8) : 0}
      faderHeight={210}
      onPreset={(preset) => onChange((current) => ({ ...current, preset }))}
      onPattern={(patternId) => onChange((current) => ({ ...current, pattern: patternId }))}
      onDice={() =>
        setPattern({
          steps: randomBits(),
          notes: Array.from({ length: STEPS }, () => randomNote()),
          ties: Array.from({ length: STEPS - 1 }, () => Math.random() > 0.75),
        })
      }
      onSwing={(swing) => onChange((current) => ({ ...current, swing }))}
      onMute={() => onChange((current) => ({ ...current, mute: !current.mute }))}
      onSolo={() => onChange((current) => ({ ...current, solo: !current.solo }))}
      onVolume={(volume) => onChange((current) => ({ ...current, volume }))}
    >
      <div className="choice-row">
        <span className="row-label">Waveform</span>
        {WAVEFORMS.map((wave) => (
          <button
            key={wave}
            type="button"
            className="pill"
            aria-pressed={track.waveform === wave}
            data-on={track.waveform === wave ? "true" : "false"}
            onClick={() => onChange((current) => ({ ...current, waveform: wave as Waveform }))}
          >
            {wave}
          </button>
        ))}
      </div>
      <div className="slider-grid three">
        <Slider label="Tune" value={track.tune} min={-12} max={12} onChange={(tune) => onChange((current) => ({ ...current, tune }))} />
        <Slider label="Cutoff" value={track.cutoff} min={0} max={100} onChange={(cutoff) => onChange((current) => ({ ...current, cutoff }))} />
        <Slider
          label="Resonance"
          value={track.resonance}
          min={0}
          max={100}
          onChange={(resonance) => onChange((current) => ({ ...current, resonance }))}
        />
        <Slider label="Env Mod" value={track.envMod} min={0} max={100} onChange={(envMod) => onChange((current) => ({ ...current, envMod }))} />
        <Slider label="Decay" value={track.decay} min={0} max={100} onChange={(decay) => onChange((current) => ({ ...current, decay }))} />
      </div>
      <div className="seq">
        {pattern.steps.map((on, i) => (
          <div key={i} className="seq-step">
            <select
              className="note"
              aria-label={`${title} note ${i + 1}`}
              value={pattern.notes[i]}
              onChange={(event) =>
                setPattern({
                  notes: pattern.notes.map((value, index) =>
                    index === i ? (event.target.value as (typeof NOTES)[number]) : value,
                  ),
                })
              }
            >
              {NOTES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <button
              type="button"
              className="pad"
              aria-label={`${title} step ${i + 1}`}
              aria-pressed={on}
              data-on={on ? "true" : "false"}
              data-playhead={playhead === i ? "true" : "false"}
              onClick={() =>
                setPattern({
                  steps: pattern.steps.map((value, index) => (index === i ? !value : value)),
                })
              }
            />
            <span className="tie-cell">
              <em>{i + 1}</em>
              {i < STEPS - 1 ? (
                <button
                  type="button"
                  className="tie"
                  aria-label={`${title} tie ${i + 1}`}
                  data-tie="true"
                  data-bridge={i === 7 ? "true" : "false"}
                  aria-pressed={pattern.ties[i]}
                  data-on={pattern.ties[i] ? "true" : "false"}
                  onClick={() =>
                    setPattern({
                      ties: pattern.ties.map((value, index) => (index === i ? !value : value)),
                    })
                  }
                />
              ) : null}
            </span>
          </div>
        ))}
      </div>
    </TrackChrome>
  )
}
