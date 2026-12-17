"use client"

import { useCallback, useEffect, useReducer, useRef, useState } from "react"
import { CommandIcon, FolderOpenIcon, PlayIcon, SaveIcon, SquareIcon } from "lucide-react"
import { toast } from "sonner"

import { BassPanel } from "@/components/groove/bass-panel"
import { DronePanel } from "@/components/groove/drone-panel"
import { GrowlPanel } from "@/components/groove/growl-panel"
import { GuitarPanel } from "@/components/groove/guitar-panel"
import { StackPanel } from "@/components/groove/stack-panel"
import { CommandMenu } from "@/components/groove/command-menu"
import { BpmField, LabeledSlider } from "@/components/groove/controls"
import { KitPanel } from "@/components/groove/kit-panel"
import { MixPanel } from "@/components/groove/mix-panel"
import { COMPUTER_KEYS } from "@/components/groove/piano"
import ShinyText from "@/components/ShinyText"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DotPattern } from "@/components/ui/dot-pattern"
import { Separator } from "@/components/ui/separator"
import { Spotlight } from "@/components/ui/spotlight"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { GrooveEngine, type AudioStatus } from "@/lib/audio/engine"
import { downloadExport, type ExportKind } from "@/lib/export/download"
import {
  PRESETS,
  PRESET_IDS,
  type PresetId,
  effectiveBassTone,
  emptyHistory,
  isHistoryEdit,
  machineEnabled,
  playbackAt,
  recordEdit,
  redoEdit,
  studioReducer,
  undoEdit,
  type EditHistory,
  type StudioAction,
} from "@/lib/music/studio"
import {
  commitGlobalLibrary,
  deleteGlobalPreset,
  globalLibraryFile,
  importGlobalLibrary,
  renameGlobalPreset,
  upsertGlobalPreset,
  useGlobalLibrary,
  type GlobalPreset,
} from "@/lib/music/global-presets"
import { useRackFinish } from "@/lib/rack"
import { loadStudio, saveStudio } from "@/lib/music/storage"
import {
  MACHINE_IDS,
  MACHINE_LABELS,
  PATTERN_IDS,
  SONG_LENGTH,
  type BassId,
  type BassPattern,
  type BassWave,
  type KitPattern,
  type MachineId,
  type PlayMode,
  type PunchVoice,
  type StudioState,
  type WarmVoice,
} from "@/lib/music/types"

type PanelId = MachineId | "stack" | "drone" | "growl" | "guitar" | "mix"

type Clip =
  | { kind: "bass"; pattern: BassPattern }
  | { kind: "warm"; pattern: KitPattern<WarmVoice> }
  | { kind: "punch"; pattern: KitPattern<PunchVoice> }

const PANELS: { id: PanelId; label: string }[] = [
  { id: "bassA", label: "Bass A" },
  { id: "bassB", label: "Bass B" },
  { id: "warm", label: "Warm" },
  { id: "punch", label: "Punch" },
  { id: "stack", label: "Stack" },
  { id: "drone", label: "Drone" },
  { id: "growl", label: "Growl" },
  { id: "guitar", label: "Guitar" },
  { id: "mix", label: "Mix" },
]

function blocksKeyboardNotes(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target.closest("[data-slot='slider']"))
}

type LiveControls = {
  togglePlay: () => void
  noteOn: (midi: number) => void
  noteOff: (midi: number) => void
  octave: number
  paletteOpen: boolean
  undo: () => void
  redo: () => void
}

function sequenceMark(steps: { gate: boolean; midi: number; accent: boolean; slide: boolean }[]): string {
  return steps.map((step) => (step.gate ? `${step.midi}${step.accent ? "!" : ""}${step.slide ? "~" : ""}` : ".")).join(" ")
}

export function Groovebox() {
  const [state, dispatch] = useReducer(studioReducer, undefined, PRESETS.techno.create)
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState(-1)
  const [bar, setBar] = useState(0)
  const [audioStatus, setAudioStatus] = useState<AudioStatus>("idle")
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [panel, setPanel] = useState<PanelId>("bassA")
  const [held, setHeld] = useState<ReadonlySet<number>>(() => new Set())
  const [clip, setClip] = useState<Clip | null>(null)
  const [historyMarks, setHistoryMarks] = useState({ undo: false, redo: false })
  const [exporting, setExporting] = useState(false)
  const globalPresets = useGlobalLibrary()
  const [presetName, setPresetName] = useState("")
  const [renameFrom, setRenameFrom] = useState<string | null>(null)
  const [rack, setRack] = useRackFinish()
  const presetFile = useRef<HTMLInputElement | null>(null)
  const stateRef = useRef<StudioState | null>(null)
  const heldRef = useRef(new Set<number>())
  const announcedRef = useRef(false)
  const historyRef = useRef<EditHistory>(emptyHistory())
  const historyLock = useRef(false)
  const engineRef = useRef<GrooveEngine | null>(null)
  const meterNode = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<PanelId>("bassA")
  const liveRef = useRef<LiveControls>({
    togglePlay: () => {},
    noteOn: () => {},
    noteOff: () => {},
    octave: state.keyboardOctave,
    paletteOpen: false,
    undo: () => {},
    redo: () => {},
  })
  if (stateRef.current == null) stateRef.current = state

  const remember = useCallback((history: EditHistory) => {
    historyRef.current = history
    setHistoryMarks({ undo: history.undo.length > 0, redo: history.redo.length > 0 })
  }, [])

  const dispatchStudio = useCallback((action: StudioAction) => {
    const current = stateRef.current
    if (!current) return
    const next = studioReducer(current, action)
    if (next === current) return
    if (!historyLock.current && isHistoryEdit(action)) remember(recordEdit(historyRef.current, current))
    stateRef.current = next
    dispatch({ type: "replace", state: next })
  }, [remember])

  const noteOn = useCallback((midi: number) => {
    if (heldRef.current.has(midi)) return
    heldRef.current.add(midi)
    setHeld(new Set(heldRef.current))
    const engine = engineRef.current
    if (!engine) return
    void engine.ensure().then(() => {
      if (!heldRef.current.has(midi)) return
      if (panelRef.current === "stack") engine.stackDown(midi)
      else if (panelRef.current === "growl") engine.growlDown(midi)
      else if (panelRef.current === "guitar") engine.guitarDown(midi)
      else engine.keyDown(midi)
    }).catch(() => {
      heldRef.current.delete(midi)
      setHeld(new Set(heldRef.current))
      toast.error("Audio could not start")
    })
  }, [])

  const noteOff = useCallback((midi: number) => {
    if (!heldRef.current.has(midi)) return
    heldRef.current.delete(midi)
    setHeld(new Set(heldRef.current))
    if (panelRef.current === "stack") engineRef.current?.stackUp(midi)
    else if (panelRef.current === "growl") engineRef.current?.growlUp()
    else if (panelRef.current === "guitar") engineRef.current?.guitarUp()
    else engineRef.current?.keyUp(midi)
  }, [])

  const togglePlay = useCallback(() => {
    const engine = engineRef.current
    if (!engine) return
    if (engine.isPlaying()) {
      engine.stop()
      setPlaying(false)
      return
    }
    void engine.start().then(() => {
      setPlaying(true)
    }).catch(() => {
      toast.error("Audio could not start")
    })
  }, [])

  useEffect(() => {
    const engine = new GrooveEngine({
      read: () => {
        const current = stateRef.current
        if (!current) throw new Error("Groove state is not ready")
        return current
      },
      onStep: (next, nextBar) => {
        setStep(next)
        setBar(nextBar)
      },
      onStatus: (status) => {
        setAudioStatus(status)
        if (status === "running" && !announcedRef.current) {
          announcedRef.current = true
          toast.success("Audio engine started")
        }
      },
    })
    engineRef.current = engine
    engine.setMeter(meterNode.current)
    return () => {
      engine.shutdown()
      if (engineRef.current === engine) engineRef.current = null
    }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.rack = rack
  }, [rack])

  useEffect(() => {
    panelRef.current = panel
    liveRef.current = {
      togglePlay,
      noteOn,
      noteOff,
      octave: state.keyboardOctave,
      paletteOpen,
      undo: liveRef.current.undo,
      redo: liveRef.current.redo,
    }
  })

  useEffect(() => {
    engineRef.current?.setFocus(panel === "bassB" ? "bassB" : "bassA")
  }, [panel])

  useEffect(() => {
    engineRef.current?.sync()
  }, [state])

  useEffect(() => {
    if (!state.drone.enabled || !state.drone.drift) return
    const id = window.setInterval(() => dispatchStudio({ type: "drone-tick" }), 500)
    return () => window.clearInterval(id)
  }, [state.drone.enabled, state.drone.drift, dispatchStudio])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setPaletteOpen((open) => !open)
        return
      }
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "z") {
        if (blocksKeyboardNotes(event.target)) return
        event.preventDefault()
        if (event.shiftKey) liveRef.current.redo()
        else liveRef.current.undo()
        return
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "y") {
        if (blocksKeyboardNotes(event.target)) return
        event.preventDefault()
        liveRef.current.redo()
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (liveRef.current.paletteOpen || blocksKeyboardNotes(event.target)) return
      if (event.code === "Space") {
        if (event.target instanceof HTMLElement && event.target.closest("button, a")) return
        event.preventDefault()
        liveRef.current.togglePlay()
        return
      }
      if (event.repeat) return
      const key = event.key.toLowerCase()
      if (key === "z" || key === "x") {
        engineRef.current?.releaseKeys()
        heldRef.current.clear()
        setHeld(new Set())
        const direction = key === "z" ? -1 : 1
        dispatchStudio({ type: "keyboard-octave", octave: liveRef.current.octave + direction })
        return
      }
      const semi = COMPUTER_KEYS[key]
      if (semi === undefined) return
      event.preventDefault()
      liveRef.current.noteOn((liveRef.current.octave + 1) * 12 + semi)
    }
    const onKeyUp = (event: KeyboardEvent) => {
      const semi = COMPUTER_KEYS[event.key.toLowerCase()]
      if (semi === undefined) return
      liveRef.current.noteOff((liveRef.current.octave + 1) * 12 + semi)
    }
    const onBlur = () => {
      heldRef.current.clear()
      setHeld(new Set())
      engineRef.current?.releaseKeys()
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    window.addEventListener("blur", onBlur)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
      window.removeEventListener("blur", onBlur)
    }
  }, [dispatchStudio])

  function loadPreset(id: PresetId) {
    dispatchStudio({ type: "replace", state: PRESETS[id].create() })
    toast.success(`${PRESETS[id].label} groove loaded`)
  }

  function onExport(kind: ExportKind) {
    const current = stateRef.current
    if (!current || exporting) return
    setExporting(true)
    const label = kind === "wav" ? "WAV" : kind === "mp3" ? "MP3" : "MIDI"
    const pending = toast.loading(`Rendering ${label}`)
    void downloadExport(current, kind)
      .then(() => {
        toast.success(`${label} exported`, { id: pending })
      })
      .catch(() => {
        toast.error(`${label} export failed`, { id: pending })
      })
      .finally(() => {
        setExporting(false)
      })
  }

  function onSave() {
    if (saveStudio(state)) toast.success("Groove saved on this device")
    else toast.error("Could not save the groove")
  }

  function onLoad() {
    const saved = loadStudio()
    if (!saved) {
      toast.error("No saved groove on this device")
      return
    }
    dispatchStudio({ type: "replace", state: saved })
    toast.success("Saved groove loaded")
  }

  function keepPresets(next: GlobalPreset[] | null, empty: string): boolean {
    if (!next) {
      toast.error(empty)
      return false
    }
    if (!commitGlobalLibrary(next)) {
      toast.error("Could not store presets")
      return false
    }
    return true
  }

  function saveGlobal() {
    const current = stateRef.current
    if (!current) return
    const next = upsertGlobalPreset(globalPresets, presetName, current)
    if (!keepPresets(next, "Name the preset first")) return
    setRenameFrom(null)
    toast.success("Preset saved")
  }

  function renameGlobal() {
    if (!renameFrom) {
      toast.error("Choose a preset to rename")
      return
    }
    const next = renameGlobalPreset(globalPresets, renameFrom, presetName)
    if (!keepPresets(next, "That name is already saved")) return
    setRenameFrom(null)
    toast.success("Preset renamed")
  }

  function loadGlobal(preset: GlobalPreset) {
    dispatchStudio({ type: "replace", state: preset.state })
    toast.success(`${preset.name} loaded`)
  }

  function exportGlobal() {
    if (globalPresets.length === 0) {
      toast.error("No saved presets")
      return
    }
    const url = URL.createObjectURL(new Blob([globalLibraryFile(globalPresets)], { type: "application/json" }))
    const link = document.createElement("a")
    link.href = url
    link.download = "sorad-groovebox-presets.json"
    link.click()
    URL.revokeObjectURL(url)
  }

  async function importGlobal(file: File) {
    try {
      const next = importGlobalLibrary(globalPresets, JSON.parse(await file.text()) as unknown)
      if (!keepPresets(next, "That file is not a preset library")) return
      toast.success("Presets imported")
    } catch {
      toast.error("That file is not a preset library")
    }
  }

  function copyPattern() {
    if (panel === "bassA" || panel === "bassB") {
      setClip({ kind: "bass", pattern: state[panel].patterns[state[panel].selected] })
      toast.success("Pattern copied")
      return
    }
    if (panel === "warm") {
      setClip({ kind: "warm", pattern: state.warm.patterns[state.warm.selected] })
      toast.success("Pattern copied")
      return
    }
    if (panel === "punch") {
      setClip({ kind: "punch", pattern: state.punch.patterns[state.punch.selected] })
      toast.success("Pattern copied")
      return
    }
    toast.error("Choose a machine to copy")
  }

  function pastePattern() {
    if (!clip) {
      toast.error("Copy a pattern first")
      return
    }
    if ((panel === "bassA" || panel === "bassB") && clip.kind === "bass") {
      dispatchStudio({ type: "paste-bass", line: panel, pattern: clip.pattern })
      toast.success("Pattern pasted")
      return
    }
    if (panel === "warm" && clip.kind === "warm") {
      dispatchStudio({ type: "paste-warm", pattern: clip.pattern })
      toast.success("Pattern pasted")
      return
    }
    if (panel === "punch" && clip.kind === "punch") {
      dispatchStudio({ type: "paste-punch", pattern: clip.pattern })
      toast.success("Pattern pasted")
      return
    }
    toast.error("That pattern belongs to a different machine")
  }

  function clearPattern() {
    if (panel !== "bassA" && panel !== "bassB" && panel !== "warm" && panel !== "punch") {
      toast.error("Choose a machine to clear")
      return
    }
    dispatchStudio({ type: "clear-pattern", machine: panel })
  }

  function undo() {
    const current = stateRef.current
    if (!current) return
    const step = undoEdit(historyRef.current, current)
    if (!step) {
      toast.error("Nothing to undo")
      return
    }
    historyLock.current = true
    remember(step.history)
    dispatchStudio({ type: "replace", state: step.state })
    historyLock.current = false
  }

  function redo() {
    const current = stateRef.current
    if (!current) return
    const step = redoEdit(historyRef.current, current)
    if (!step) {
      toast.error("Nothing to redo")
      return
    }
    historyLock.current = true
    remember(step.history)
    dispatchStudio({ type: "replace", state: step.state })
    historyLock.current = false
  }

  useEffect(() => {
    liveRef.current.undo = undo
    liveRef.current.redo = redo
  })

  const focusLine: BassId = panel === "bassB" ? "bassB" : "bassA"
  const playingNow = playbackAt(state, state.mode === "song" ? bar : 0)
  const editingMachine: MachineId | null =
    panel === "bassA" || panel === "bassB" || panel === "warm" || panel === "punch" ? panel : null
  const showStep =
    editingMachine === null
      ? -1
      : state.mode === "pattern" || bar === state.songIndex
        ? playingNow[editingMachine].patternId === state[editingMachine].selected
          ? step
          : -1
        : -1
  const canPaste =
    (clip?.kind === "bass" && (panel === "bassA" || panel === "bassB")) ||
    (clip?.kind === "warm" && panel === "warm") ||
    (clip?.kind === "punch" && panel === "punch")
  const loopEnd = state.loopStart + state.loopBars

  return (
    <div className="relative min-h-dvh overflow-hidden" data-rack={rack}>
      <DotPattern
        width={28}
        height={28}
        cr={1}
        className="studio-atmosphere text-zinc-600/80 [mask-image:radial-gradient(ellipse_at_top,white,transparent_75%)]"
      />
      <Spotlight className="studio-atmosphere -top-20 left-0 md:left-32" fill="#e4e4e7" />
      <div className="relative z-10 mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-4 px-3 py-4 sm:px-6 sm:py-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <ShinyText
              text="SONIC RADIATION"
              color="#a1a1aa"
              shineColor="#ffffff"
              speed={5}
              delay={1.4}
              shineWidth={24}
              softness={0.7}
              bands={2}
              angle={115}
              className="font-mono text-[10px] tracking-[0.32em] sm:text-xs"
            />
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
              SoRad Groovebox
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1" role="group" aria-label="Rack finish">
              <Button
                type="button"
                size="sm"
                variant={rack === "dark" ? "default" : "outline"}
                aria-pressed={rack === "dark"}
                onClick={() => setRack("dark")}
              >
                Dark
              </Button>
              <Button
                type="button"
                size="sm"
                variant={rack === "silver" ? "default" : "outline"}
                aria-pressed={rack === "silver"}
                onClick={() => setRack("silver")}
              >
                Silver
              </Button>
            </div>
            <Badge variant="outline" className="border-white/20 bg-white/5 text-zinc-200">
              16-step sequences
            </Badge>
          </div>
        </header>

        <section className="rack grid min-w-0 gap-3 rounded-2xl p-3 sm:p-4" aria-label="Transport">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={!historyMarks.undo} onClick={undo}>
              Undo
            </Button>
            <Button type="button" variant="outline" disabled={!historyMarks.redo} onClick={redo}>
              Redo
            </Button>
            <Button type="button" size="lg" aria-pressed={playing} onClick={togglePlay}>
              {playing ? <SquareIcon /> : <PlayIcon />}
              {playing ? "Stop" : "Play"}
            </Button>
            <Tooltip>
              <TooltipTrigger
                render={<Button type="button" variant="outline" aria-keyshortcuts="Control+K Meta+K" />}
                onClick={() => setPaletteOpen(true)}
              >
                <CommandIcon />
                Commands
              </TooltipTrigger>
              <TooltipContent>Ctrl or Cmd K</TooltipContent>
            </Tooltip>
            <Separator orientation="vertical" className="hidden h-6 sm:block" />
            <ToggleGroup
              value={[state.mode]}
              onValueChange={(values) => {
                const next = values[0]
                if (next === "pattern" || next === "song") dispatchStudio({ type: "mode", mode: next })
              }}
              spacing={1}
            >
              <ToggleGroupItem value="pattern" aria-label="Pattern mode">
                Pattern
              </ToggleGroupItem>
              <ToggleGroupItem value="song" aria-label="Song mode">
                Song
              </ToggleGroupItem>
            </ToggleGroup>
            {PRESET_IDS.map((id) => (
              <Button key={id} type="button" variant="outline" onClick={() => loadPreset(id)}>
                {PRESETS[id].label}
              </Button>
            ))}
            <Button type="button" variant="outline" onClick={onSave} aria-label="Save groove">
              <SaveIcon />
              Save
            </Button>
            <Button type="button" variant="outline" onClick={onLoad} aria-label="Load saved groove">
              <FolderOpenIcon />
              Load
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2" data-global-names={globalPresets.map((preset) => preset.name).join("|")}>
            <Input
              aria-label="Global preset name"
              placeholder="Preset name"
              value={presetName}
              onChange={(event) => setPresetName(event.target.value)}
              className="h-8 w-36"
            />
            <Button type="button" variant="outline" onClick={saveGlobal}>
              Save preset
            </Button>
            <Button type="button" variant="outline" onClick={renameGlobal}>
              Rename
            </Button>
            <Button type="button" variant="outline" onClick={exportGlobal}>
              Export presets
            </Button>
            <Button type="button" variant="outline" onClick={() => presetFile.current?.click()}>
              Import presets
            </Button>
            <input
              ref={presetFile}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Import preset file"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (file) void importGlobal(file)
              }}
            />
            {globalPresets.map((preset) => (
              <span key={preset.name} className="flex items-center gap-1">
                <Button type="button" size="sm" variant="outline" aria-label={`Load preset ${preset.name}`} onClick={() => loadGlobal(preset)}>
                  {preset.name}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Rename ${preset.name}`}
                  onClick={() => {
                    setRenameFrom(preset.name)
                    setPresetName(preset.name)
                  }}
                >
                  Rename
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Delete ${preset.name}`}
                  onClick={() => {
                    if (keepPresets(deleteGlobalPreset(globalPresets, preset.name), "Could not delete that preset")) {
                      if (renameFrom === preset.name) setRenameFrom(null)
                      toast.success("Preset deleted")
                    }
                  }}
                >
                  Delete
                </Button>
              </span>
            ))}
          </div>
          <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_minmax(0,1fr)_9rem]">
            <LabeledSlider
              label="Tempo"
              min={60}
              max={180}
              step={1}
              value={state.bpm}
              display={`${state.bpm} BPM`}
              onChange={(bpm) => dispatchStudio({ type: "bpm", bpm })}
            />
            <BpmField bpm={state.bpm} onChange={(bpm) => dispatchStudio({ type: "bpm", bpm })} />
            <LabeledSlider
              label="Shuffle"
              min={0}
              max={100}
              step={1}
              value={Math.round(state.shuffle * 100)}
              display={`${Math.round(state.shuffle * 100)}%`}
              onChange={(shuffle) => dispatchStudio({ type: "shuffle", shuffle: shuffle / 100 })}
            />
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-zinc-300">Level</span>
              <div className="flex h-8 items-center" aria-hidden="true">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    ref={(node) => {
                      meterNode.current = node
                      engineRef.current?.setMeter(node)
                    }}
                    data-level="0"
                    className="h-full w-full origin-left bg-zinc-100"
                    style={{ transform: "scaleX(0)" }}
                  />
                </div>
              </div>
            </div>
          </div>
          <p
            className="font-mono text-[11px] text-zinc-400"
            data-audio-state={audioStatus}
            data-playing={playing ? "true" : "false"}
            data-step={step}
            data-bar={bar}
            data-mode={state.mode}
            data-bpm={state.bpm}
            data-panel={panel}
            data-stack={state.stack.preset}
            data-stack-on={state.stack.enabled ? "true" : "false"}
            data-drone={state.drone.preset}
            data-drone-on={state.drone.enabled ? "true" : "false"}
            data-can-undo={historyMarks.undo ? "true" : "false"}
            data-can-redo={historyMarks.redo ? "true" : "false"}
            data-bass-a={sequenceMark(state.bassA.patterns[state.bassA.selected].steps)}
            data-bass-b={sequenceMark(state.bassB.patterns[state.bassB.selected].steps)}
            data-warm={state.warm.patterns[state.warm.selected].lanes.kick.join("")}
            data-punch={state.punch.patterns[state.punch.selected].lanes.kick.join("")}
            data-stack-notes={sequenceMark(state.stack.steps)}
            data-drone-home={state.drone.home.join(",")}
            data-growl={sequenceMark(state.growl.steps)}
            data-growl-on={state.growl.enabled ? "true" : "false"}
            data-guitar={sequenceMark(state.guitar.steps)}
            data-guitar-on={state.guitar.enabled ? "true" : "false"}
          >
            {state.mode === "song"
              ? `Song · bar ${bar + 1} · ${playing ? `step ${step + 1} / 16` : "stopped"}`
              : playing
                ? `Pattern · step ${step + 1} / 16`
                : "Pattern · stopped"}{" "}
            · {state.bpm} BPM · {audioStatus === "running" ? "audio on" : "audio idle"}
          </p>
        </section>

        <section className="rack grid min-w-0 gap-3 rounded-2xl p-3 sm:p-4" aria-label="Arrangement">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-[11px] tracking-[0.22em] text-zinc-400 uppercase">
              {state.mode === "song" ? "Song" : "Patterns"}
            </h2>
            <ToggleGroup
              value={[panel]}
              onValueChange={(values) => {
                const next = values[0]
                if (
                  next === "bassA" ||
                  next === "bassB" ||
                  next === "warm" ||
                  next === "punch" ||
                  next === "stack" ||
                  next === "drone" ||
                  next === "growl" ||
                  next === "guitar" ||
                  next === "mix"
                ) {
                  heldRef.current.clear()
                  setHeld(new Set())
                  engineRef.current?.releaseKeys()
                  setPanel(next)
                }
              }}
              spacing={1}
              className="flex flex-wrap"
            >
              {PANELS.map((item) => (
                <ToggleGroupItem key={item.id} value={item.id} aria-label={item.label}>
                  {item.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          {editingMachine ? (
            <div className="grid grid-cols-4 gap-1 sm:grid-cols-8">
              {PATTERN_IDS.map((id) => (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant={state[editingMachine].selected === id ? "default" : "outline"}
                  aria-pressed={state[editingMachine].selected === id}
                  onClick={() => dispatchStudio({ type: "select-pattern", machine: editingMachine, pattern: id })}
                >
                  {id}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500">Levels, delay, drive, the pattern filter, and the compressor.</p>
          )}
          {state.mode === "song" ? (
            <div className="grid gap-3">
              <div className="grid grid-cols-8 gap-1 sm:grid-cols-[repeat(16,minmax(0,1fr))]">
                {state.song.map((songBar, index) => {
                  const slot = editingMachine ? songBar[editingMachine] : null
                  const inLoop = index >= state.loopStart && index < loopEnd
                  const playingBar = playing && bar === index
                  return (
                    <button
                      key={index}
                      type="button"
                      aria-pressed={state.songIndex === index}
                      aria-label={`Bar ${index + 1}`}
                      onClick={() => dispatchStudio({ type: "select-bar", bar: index })}
                      className={`h-12 rounded-md border font-mono text-[10px] ${
                        state.songIndex === index ? "step-on border-white/50 text-zinc-900" : "border-white/10 bg-zinc-950/80 text-zinc-300"
                      } ${inLoop ? "" : "opacity-40"} ${playingBar ? "ring-2 ring-white" : ""}`}
                    >
                      <span className="block text-[9px] text-zinc-500">{index + 1}</span>
                      {slot ? (slot.enabled ? slot.pattern : "–") : "·"}
                    </button>
                  )
                })}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <LabeledSlider
                  label="Loop from"
                  min={1}
                  max={SONG_LENGTH}
                  step={1}
                  value={state.loopStart + 1}
                  display={`Bar ${state.loopStart + 1}`}
                  onChange={(value) => dispatchStudio({ type: "loop-start", bar: value - 1 })}
                />
                <LabeledSlider
                  label="Loop length"
                  min={1}
                  max={SONG_LENGTH}
                  step={1}
                  value={state.loopBars}
                  display={`${state.loopBars} bars`}
                  onChange={(bars) => dispatchStudio({ type: "loop-bars", bars })}
                />
              </div>
            </div>
          ) : null}
          {editingMachine ? (
            <div className="flex flex-wrap gap-1">
              {MACHINE_IDS.map((id) => (
                <Toggle
                  key={id}
                  size="sm"
                  variant="outline"
                  pressed={machineEnabled(state, id)}
                  onPressedChange={(enabled) => {
                    dispatchStudio({ type: "machine-enabled", machine: id, enabled })
                  }}
                  aria-label={`${MACHINE_LABELS[id]} ${machineEnabled(state, id) ? "on" : "off"}`}
                >
                  {MACHINE_LABELS[id]}
                </Toggle>
              ))}
            </div>
          ) : null}
        </section>

        {panel === "bassA" || panel === "bassB" ? (
          <BassPanel
            line={panel}
            state={state}
            currentStep={showStep}
            held={held}
            canPaste={canPaste}
            onChange={dispatchStudio}
            onNoteOn={noteOn}
            onNoteOff={noteOff}
            onCopy={copyPattern}
            onPaste={pastePattern}
          />
        ) : null}
        {panel === "warm" || panel === "punch" ? (
          <KitPanel
            kind={panel}
            state={state}
            currentStep={showStep}
            canPaste={canPaste}
            onChange={dispatchStudio}
            onCopy={copyPattern}
            onPaste={pastePattern}
          />
        ) : null}
        {panel === "stack" ? <StackPanel state={state} currentStep={showStep} onChange={dispatchStudio} /> : null}
        {panel === "drone" ? <DronePanel state={state} onChange={dispatchStudio} /> : null}
        {panel === "growl" ? <GrowlPanel state={state} currentStep={step} onChange={dispatchStudio} /> : null}
        {panel === "guitar" ? <GuitarPanel state={state} currentStep={step} onChange={dispatchStudio} /> : null}
        {panel === "mix" ? (
          <MixPanel
            state={state}
            currentStep={step}
            exporting={exporting}
            onChange={dispatchStudio}
            onExport={onExport}
          />
        ) : null}

        <p className="max-w-3xl text-xs leading-5 text-zinc-500">
          Keys A through K play {focusLine === "bassA" ? "Bass A" : "Bass B"} while you hold them. Z and X move
          the octave, and Space starts or stops. Ctrl or Cmd Z undoes a pattern or preset edit, and Shift Z
          does it again. Shuffle delays the offbeats of patterns that have it switched on. In song mode, each
          bar picks a pattern for every machine. Random writes a new pattern on the machine you are editing.
        </p>
        <footer className="pb-2 text-center font-mono text-[10px] tracking-[0.22em] text-zinc-600 uppercase">
          Sonic Radiation · Dallas
        </footer>
      </div>
      <CommandMenu
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        playing={playing}
        mode={state.mode}
        wave={effectiveBassTone(state, focusLine).wave}
        onTogglePlay={togglePlay}
        onMode={(mode: PlayMode) => dispatchStudio({ type: "mode", mode })}
        onPreset={loadPreset}
        onSave={onSave}
        onLoad={onLoad}
        onWave={(wave: BassWave) => dispatchStudio({ type: "bass-tone", line: focusLine, patch: { wave } })}
        onClear={clearPattern}
        onCopy={copyPattern}
        onPaste={pastePattern}
        onUndo={undo}
        onRedo={redo}
        onExport={onExport}
      />
    </div>
  )
}
