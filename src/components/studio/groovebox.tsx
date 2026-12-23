"use client"

import { ChevronDown, ChevronUp, Menu, Play, Repeat, Square } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { randomBassPattern } from "@/lib/audio/bass"
import { randomSynth1Pattern } from "@/lib/audio/synth1"
import { randomSynth2Pattern } from "@/lib/audio/synth2"
import { randomDrumPattern } from "@/lib/audio/drums"
import { useGrooveEngine } from "@/lib/audio/use-groove-engine"
import { exportMidi, midiFilename } from "@/lib/midi"
import { downloadBlob, parseProject, projectFilename, serializeProject } from "@/lib/project"
import { renderWav, wavFilename } from "@/lib/wav"
import {
  applyDrumPreset,
  applyGlobalPreset,
  applySynthPreset,
  createStudio,
  resetDrumSound,
  resetSynthSound,
} from "@/lib/presets"
import {
  GLOBAL_PRESETS,
  KIT_PIECES,
  NOTES,
  PATTERNS,
  STEPS,
  TRACK_PRESETS,
  WAVEFORMS,
  clamp,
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

type MenuId = "global" | TrackId

type MenuEntry =
  | { type: "item"; label: string; onSelect: () => void }
  | { type: "divider" }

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
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const wavBusy = useRef(false)
  const { play, stop, playhead, meter, drumsMeter, bassMeter, synth1Meter, synth2Meter } = useGrooveEngine(state, (playing, nextPlayhead) => {
    setState((current) => {
      const playheadValue = nextPlayhead < 0 ? 0 : nextPlayhead
      if (current.playing === playing && current.playhead === playheadValue) return current
      return { ...current, playing, playhead: playheadValue }
    })
  })

  useEffect(() => {
    const close = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Element) || !target.closest(".menu")) setOpenMenu(null)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null)
    }
    window.addEventListener("mousedown", close)
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("mousedown", close)
      window.removeEventListener("keydown", onKey)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 2400)
    return () => window.clearTimeout(id)
  }, [toast])

  const patch = (partial: Partial<StudioState>) => setState((current) => ({ ...current, ...partial }))

  const updateDrums = (updater: (track: DrumTrack) => DrumTrack) =>
    setState((current) => ({ ...current, drums: updater(current.drums) }))

  const updateSynth = (id: SynthId, updater: (track: SynthTrack) => SynthTrack) =>
    setState((current) => ({ ...current, [id]: updater(current[id]) }))

  const closeMenu = () => setOpenMenu(null)
  const toggleMenu = (id: MenuId) => setOpenMenu((current) => (current === id ? null : id))
  const notifyBackend = (action: string) => {
    setToast(`${action} is ready for the audio/export backend.`)
    closeMenu()
  }

  const saveProject = () => {
    downloadBlob(projectFilename(state), new Blob([JSON.stringify(serializeProject(state), null, 2)], { type: "application/json" }))
    setToast("Saved project JSON.")
    closeMenu()
  }

  const exportWavFile = () => {
    if (wavBusy.current) return
    wavBusy.current = true
    setToast("Rendering WAV…")
    closeMenu()
    void renderWav(state)
      .then((bytes) => {
        downloadBlob(wavFilename(state), new Blob([bytes], { type: "audio/wav" }))
        setToast("Exported WAV.")
      })
      .catch(() => setToast("Could not export WAV."))
      .finally(() => {
        wavBusy.current = false
      })
  }

  const exportMidiFile = () => {
    const bytes = exportMidi(state)
    downloadBlob(midiFilename(state), new Blob([bytes], { type: "audio/midi" }))
    setToast("Exported MIDI.")
    closeMenu()
  }

  const importProject = async (file: File | undefined) => {
    if (!file) return
    try {
      const next = parseProject(await file.text(), state)
      setState(next)
      setToast("Imported project JSON.")
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not import that file.")
    } finally {
      if (importRef.current) importRef.current.value = ""
    }
  }

  const clearAll = () => {
    setState((current) => ({
      ...current,
      drums: clearDrumTrack(current.drums, true),
      bass: clearSynthTrack(current.bass, true),
      synth1: clearSynthTrack(current.synth1, true),
      synth2: clearSynthTrack(current.synth2, true),
    }))
    closeMenu()
  }

  const resetDefaults = () => {
    stop()
    setState(createStudio())
    closeMenu()
  }

  const clearTrack = (id: TrackId) => {
    setState((current) => clearTrackState(current, id))
    closeMenu()
  }

  const resetTrack = (id: TrackId) => {
    setState((current) => resetTrackState(current, id))
    closeMenu()
  }

  const globalItems: MenuEntry[] = [
    { type: "item", label: "Save Project", onSelect: saveProject },
    { type: "item", label: "Import Project", onSelect: () => importRef.current?.click() },
    { type: "divider" },
    { type: "item", label: "Export WAV", onSelect: exportWavFile },
    { type: "item", label: "Export MIDI", onSelect: exportMidiFile },
    { type: "divider" },
    { type: "item", label: "Clear All", onSelect: clearAll },
    { type: "item", label: "Reset Defaults", onSelect: resetDefaults },
  ]

  const trackItems = (id: TrackId): MenuEntry[] => [
    { type: "item", label: "Save Track", onSelect: () => notifyBackend("Save Track") },
    { type: "item", label: "Import Track", onSelect: () => notifyBackend("Import Track") },
    { type: "divider" },
    { type: "item", label: "Export WAV", onSelect: exportWavFile },
    { type: "item", label: "Export MIDI", onSelect: exportMidiFile },
    { type: "divider" },
    { type: "item", label: "Clear Track", onSelect: () => clearTrack(id) },
    { type: "item", label: "Reset Track", onSelect: () => resetTrack(id) },
  ]

  const soundingStep = playhead >= 0 ? playhead : -1

  const randomizeAll = () => {
    setState((current) => ({
      ...current,
      drums: {
        ...current.drums,
        patterns: {
          ...current.drums.patterns,
          [current.drums.pattern]: randomDrumPattern(current.drums.patterns[current.drums.pattern]),
        },
      },
      bass: {
        ...current.bass,
        patterns: { ...current.bass.patterns, [current.bass.pattern]: randomBassPattern() },
      },
      synth1: {
        ...current.synth1,
        patterns: { ...current.synth1.patterns, [current.synth1.pattern]: randomSynth1Pattern() },
      },
      synth2: {
        ...current.synth2,
        patterns: { ...current.synth2.patterns, [current.synth2.pattern]: randomSynth2Pattern() },
      },
    }))
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="header-lead">
            <StudioMenu
              id="global"
              label="Project menu"
              open={openMenu === "global"}
              items={globalItems}
              onToggle={() => toggleMenu("global")}
            />
            <select
              className="select select-global"
              aria-label="Global preset"
              value={state.preset}
              onChange={(event) => setState((current) => applyGlobalPreset(current, event.target.value))}
            >
              {GLOBAL_PRESETS.map((preset) => (
                <option key={preset}>{preset}</option>
              ))}
            </select>
          </div>
          <span className="header-rule" aria-hidden="true" />
          <div className="header-controls">
            <div className="transport">
              <button
                type="button"
                className="icon-btn"
                aria-label="Randomize all tracks"
                title="Randomize all tracks"
                onClick={randomizeAll}
              >
                <DiceIcon />
              </button>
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
                onClick={() => {
                  play()
                  patch({ playing: true })
                }}
              >
                <Play size={16} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Stop"
                onClick={() => {
                  stop()
                  patch({ playing: false, playhead: 0 })
                }}
              >
                <Square size={14} />
              </button>
            </div>
            <span className="header-rule" aria-hidden="true" />
            <div className="bpm">
              <button type="button" aria-label="Decrease BPM" onClick={() => patch({ bpm: clamp(state.bpm - 1, 60, 200) })}>
                <ChevronDown size={16} />
              </button>
              <div className="bpm-readout">
                <input
                  aria-label="BPM"
                  type="number"
                  min={60}
                  max={200}
                  value={state.bpm}
                  onChange={(event) => patch({ bpm: clamp(Number(event.target.value) || 60, 60, 200) })}
                />
                <span>BPM</span>
              </div>
              <button type="button" aria-label="Increase BPM" onClick={() => patch({ bpm: clamp(state.bpm + 1, 60, 200) })}>
                <ChevronUp size={16} />
              </button>
            </div>
            <span className="header-rule" aria-hidden="true" />
            <div className="master">
              <div className="master-volume">
                <Slider label="Volume" value={state.volume} min={0} max={100} onChange={(volume) => patch({ volume })} />
                <Meter count={24} lit={meter} />
              </div>
              <button
                type="button"
                className="pill mute"
                aria-pressed={state.muted}
                data-on={state.muted ? "true" : "false"}
                onClick={() => patch({ muted: !state.muted })}
              >
                Mute
              </button>
            </div>
          </div>
          <div className="header-brand">
            <span className="header-rule" aria-hidden="true" />
            <strong className="brand">SoRad Groovebox</strong>
          </div>
        </div>
      </header>

      <main className="tracks">
        {TRACKS.map((track) =>
          track.id === "drums" ? (
            <DrumCard
              key={track.id}
              track={state.drums}
              playhead={soundingStep}
              playing={state.playing}
              meter={drumsMeter}
              menuOpen={openMenu === "drums"}
              menuItems={trackItems("drums")}
              onMenuToggle={() => toggleMenu("drums")}
              onChange={updateDrums}
            />
          ) : (
            <SynthCard
              key={track.id}
              id={track.id}
              title={track.title}
              track={state[track.id]}
              playhead={soundingStep}
              playing={state.playing}
              meter={
                track.id === "bass" ? bassMeter : track.id === "synth1" ? synth1Meter : synth2Meter
              }
              menuOpen={openMenu === track.id}
              menuItems={trackItems(track.id)}
              onMenuToggle={() => toggleMenu(track.id)}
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
      <input
        ref={importRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          void importProject(event.target.files?.[0])
          closeMenu()
        }}
      />
      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  )
}

function clearDrumTrack(track: DrumTrack, allPatterns = false): DrumTrack {
  const patterns = { ...track.patterns }
  const ids = allPatterns ? PATTERNS : [track.pattern]
  for (const id of ids) {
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

function clearSynthTrack(track: SynthTrack, allPatterns = false): SynthTrack {
  const patterns = { ...track.patterns }
  const ids = allPatterns ? PATTERNS : [track.pattern]
  for (const id of ids) {
    patterns[id] = {
      ...patterns[id],
      steps: Array.from({ length: STEPS }, () => false),
      ties: Array.from({ length: STEPS - 1 }, () => false),
    }
  }
  return { ...track, patterns }
}

function clearTrackState(state: StudioState, id: TrackId): StudioState {
  switch (id) {
    case "drums":
      return { ...state, drums: clearDrumTrack(state.drums) }
    case "bass":
      return { ...state, bass: clearSynthTrack(state.bass) }
    case "synth1":
      return { ...state, synth1: clearSynthTrack(state.synth1) }
    case "synth2":
      return { ...state, synth2: clearSynthTrack(state.synth2) }
    default: {
      const exhaustive: never = id
      return exhaustive
    }
  }
}

function resetTrackState(state: StudioState, id: TrackId): StudioState {
  switch (id) {
    case "drums":
      return { ...state, drums: resetDrumSound(state.drums) }
    case "bass":
      return { ...state, bass: resetSynthSound("bass", state.bass) }
    case "synth1":
      return { ...state, synth1: resetSynthSound("synth1", state.synth1) }
    case "synth2":
      return { ...state, synth2: resetSynthSound("synth2", state.synth2) }
    default: {
      const exhaustive: never = id
      return exhaustive
    }
  }
}

function StudioMenu({
  id,
  label,
  open,
  items,
  onToggle,
}: {
  id: MenuId
  label: string
  open: boolean
  items: MenuEntry[]
  onToggle: () => void
}) {
  return (
    <div className={id === "global" ? "menu menu-global" : "menu menu-track"}>
      <button
        type="button"
        className={id === "global" ? "icon-btn menu-btn" : "sq menu-btn track-menu-btn"}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={onToggle}
      >
        <Menu size={16} />
      </button>
      {open ? (
        <div className="menu-pop" role="menu">
          {items.map((item, index) =>
            item.type === "divider" ? (
              <div key={`divider-${index}`} className="menu-divider" role="separator" />
            ) : (
              <button key={item.label} type="button" role="menuitem" onClick={item.onSelect}>
                {item.label}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  )
}

function TrackChrome({
  title,
  trackId,
  preset,
  presets,
  pattern,
  swing,
  mute,
  solo,
  volume,
  meter,
  faderHeight,
  menuOpen,
  menuItems,
  onMenuToggle,
  onPreset,
  onPattern,
  onDice,
  onSwing,
  onMute,
  onSolo,
  onVolume,
  children,
  sequencer,
}: {
  title: string
  trackId: TrackId
  preset: string
  presets: readonly string[]
  pattern: PatternId
  swing: number
  mute: boolean
  solo: boolean
  volume: number
  meter: number
  faderHeight: number
  menuOpen: boolean
  menuItems: MenuEntry[]
  onMenuToggle: () => void
  onPreset: (preset: string) => void
  onPattern: (pattern: PatternId) => void
  onDice: () => void
  onSwing: (swing: number) => void
  onMute: () => void
  onSolo: () => void
  onVolume: (volume: number) => void
  children: ReactNode
  sequencer: ReactNode
}) {
  return (
    <section className={title === "Drums" ? "card card-drums" : "card"}>
      <div className="card-main">
        <h2>{title}</h2>
        <div className="control-row">
          <div className="control-left">
            <div className="preset-cluster">
              <StudioMenu
                id={trackId}
                label={`${title} menu`}
                open={menuOpen}
                items={menuItems}
                onToggle={onMenuToggle}
              />
              <select className="select select-track" aria-label={`${title} preset`} value={preset} onChange={(event) => onPreset(event.target.value)}>
              {presets.map((item) => (
                <option key={item}>{item}</option>
              ))}
              </select>
            </div>
          </div>
          <div className="control-right">
            <button type="button" className="pill mute track-mute" aria-pressed={mute} data-on={mute ? "true" : "false"} onClick={onMute}>
              Mute
            </button>
            <button type="button" className="pill mute track-solo" aria-pressed={solo} data-on={solo ? "true" : "false"} onClick={onSolo}>
              Solo
            </button>
          </div>
        </div>
        {children}
        <div className="choice-row">
          <span className="row-label">Pattern</span>
          {PATTERNS.map((id) => (
            <button
              key={id}
              type="button"
              className="pill"
              aria-pressed={pattern === id}
              data-on={pattern === id ? "true" : "false"}
              onClick={() => onPattern(id)}
            >
              {id}
            </button>
          ))}
          <button type="button" className="pill dice" aria-label={`${title} randomize`} onClick={onDice}>
            <DiceIcon />
          </button>
        </div>
        <div className="slider-grid three">
          <Slider label="Swing" value={swing} min={0} max={100} onChange={onSwing} />
        </div>
        {sequencer}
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
        <div className="strip-toggles">
          <button type="button" className="pill mute" aria-pressed={mute} data-on={mute ? "true" : "false"} onClick={onMute}>
            Mute
          </button>
          <button type="button" className="pill mute" aria-pressed={solo} data-on={solo ? "true" : "false"} onClick={onSolo}>
            Solo
          </button>
        </div>
      </aside>
    </section>
  )
}

function DrumCard({
  track,
  playhead,
  playing,
  meter,
  menuOpen,
  menuItems,
  onMenuToggle,
  onChange,
}: {
  track: DrumTrack
  playhead: number
  playing: boolean
  meter: number
  menuOpen: boolean
  menuItems: MenuEntry[]
  onMenuToggle: () => void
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
      trackId="drums"
      preset={track.preset}
      presets={TRACK_PRESETS.drums}
      pattern={track.pattern}
      swing={track.swing}
      mute={track.mute}
      solo={track.solo}
      volume={track.volume}
      meter={meter}
      faderHeight={180}
      menuOpen={menuOpen}
      menuItems={menuItems}
      onMenuToggle={onMenuToggle}
      onPreset={(preset) => onChange((current) => applyDrumPreset(current, preset))}
      onPattern={(pattern) => onChange((current) => ({ ...current, pattern }))}
      onDice={() =>
        onChange((current) => ({
          ...current,
          patterns: {
            ...current.patterns,
            [current.pattern]: randomDrumPattern(current.patterns[current.pattern]),
          },
        }))
      }
      onSwing={(swing) => onChange((current) => ({ ...current, swing }))}
      onMute={() => onChange((current) => ({ ...current, mute: !current.mute }))}
      onSolo={() => onChange((current) => ({ ...current, solo: !current.solo }))}
      onVolume={(volume) => onChange((current) => ({ ...current, volume }))}
      sequencer={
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
      }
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
        <Slider label="Volume" value={voice.level} min={0} max={100} onChange={(level) => setVoice({ level })} />
        <Slider label="Tune" value={voice.tune} min={-12} max={12} onChange={(tune) => setVoice({ tune })} />
        <Slider label="Decay" value={voice.decay} min={0} max={100} onChange={(decay) => setVoice({ decay })} />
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
  meter,
  menuOpen,
  menuItems,
  onMenuToggle,
  onChange,
}: {
  id: SynthId
  title: string
  track: SynthTrack
  playhead: number
  playing: boolean
  meter?: number
  menuOpen: boolean
  menuItems: MenuEntry[]
  onMenuToggle: () => void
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
      trackId={id}
      preset={track.preset}
      presets={TRACK_PRESETS[id]}
      pattern={track.pattern}
      swing={track.swing}
      mute={track.mute}
      solo={track.solo}
      volume={track.volume}
      meter={meter ?? (playing && !track.mute ? Math.round(track.volume / 8) : 0)}
      faderHeight={210}
      menuOpen={menuOpen}
      menuItems={menuItems}
      onMenuToggle={onMenuToggle}
      onPreset={(preset) => onChange((current) => applySynthPreset(id, current, preset))}
      onPattern={(patternId) => onChange((current) => ({ ...current, pattern: patternId }))}
      onDice={() =>
        setPattern(
          id === "bass"
            ? randomBassPattern()
            : id === "synth1"
              ? randomSynth1Pattern()
              : randomSynth2Pattern(),
        )
      }
      onSwing={(swing) => onChange((current) => ({ ...current, swing }))}
      onMute={() => onChange((current) => ({ ...current, mute: !current.mute }))}
      onSolo={() => onChange((current) => ({ ...current, solo: !current.solo }))}
      onVolume={(volume) => onChange((current) => ({ ...current, volume }))}
      sequencer={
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
      }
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
    </TrackChrome>
  )
}
